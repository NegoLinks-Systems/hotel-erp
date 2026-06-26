// ============================================================================
// PUBLIC BOOKING ENGINE (edge function)
//
// The one truly public surface. Rather than open anonymous read/write RLS on
// rooms, rates, reservations and guests, all public booking goes through this
// function: it runs with the service role, validates every input itself, and
// is the only path by which an un-authenticated visitor can touch the database.
//
// Two actions:
//   search → given a property + dates + party size, return bookable room types
//            with live availability and the nightly rate.
//   book   → re-check availability, create/find the guest, and create the
//            reservation + room assignment. Returns a booking reference.
//
// Deploy:  supabase functions deploy book
// It is safe to call with the anon key (no user account required); the function
// never trusts the caller and does all checks server-side.
// ============================================================================
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ACTIVE_RES = ["cancelled", "no_show", "checked_out"]; // statuses that DON'T block a room
const UNSELLABLE_ROOM = ["out_of_service", "blocked", "maintenance"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    const property = await resolveProperty(admin, body);
    if (!property) return json({ error: "We couldn't find that property." }, 404);

    const dates = validateDates(body.check_in, body.check_out);
    if ("error" in dates) return json(dates, 400);

    if (body.action === "search") {
      return json(await search(admin, property, dates, Number(body.adults) || 1));
    }
    if (body.action === "book") {
      return json(await book(admin, property, dates, body));
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unexpected error." }, 500);
  }
});

interface Prop { id: string; organization_id: string; name: string; currency: string | null }
interface Dates { checkIn: string; checkOut: string; nights: number }

async function resolveProperty(admin: SupabaseClient, body: Record<string, unknown>): Promise<Prop | null> {
  let q = admin.from("properties").select("id, organization_id, name, currency").eq("is_active", true).is("deleted_at", null);
  if (body.property_id) q = q.eq("id", body.property_id as string);
  else if (body.org_slug) {
    const { data: org } = await admin.from("organizations").select("id").eq("slug", body.org_slug as string).maybeSingle();
    if (!org) return null;
    q = q.eq("organization_id", (org as { id: string }).id);
  } else return null;
  const { data } = await q.order("created_at").limit(1).maybeSingle();
  return (data as Prop) ?? null;
}

function validateDates(ci: unknown, co: unknown): Dates | { error: string } {
  if (typeof ci !== "string" || typeof co !== "string") return { error: "Please provide check-in and check-out dates." };
  const checkIn = ci.slice(0, 10), checkOut = co.slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  if (checkIn < today) return { error: "Check-in can't be in the past." };
  if (checkOut <= checkIn) return { error: "Check-out must be after check-in." };
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
  return { checkIn, checkOut, nights };
}

// Rooms of each type that aren't blocked AND aren't already booked for the range.
async function availableRoomsByType(admin: SupabaseClient, property: Prop, d: Dates) {
  const { data: rooms } = await admin
    .from("rooms")
    .select("id, room_type_id, status")
    .eq("property_id", property.id)
    .is("deleted_at", null);
  const sellable = (rooms ?? []).filter((r: { status: string }) => !UNSELLABLE_ROOM.includes(r.status)) as { id: string; room_type_id: string }[];
  const roomIds = sellable.map((r) => r.id);
  if (roomIds.length === 0) return new Map<string, string[]>();

  // Overlapping active bookings → which physical rooms are taken.
  const { data: booked } = await admin
    .from("reservation_rooms")
    .select("room_id, status, check_in_date, check_out_date")
    .in("room_id", roomIds)
    .lt("check_in_date", d.checkOut)
    .gt("check_out_date", d.checkIn);
  const takenIds = new Set(
    (booked ?? []).filter((b: { status: string }) => !ACTIVE_RES.includes(b.status)).map((b: { room_id: string }) => b.room_id)
  );

  const byType = new Map<string, string[]>();
  for (const r of sellable) {
    if (takenIds.has(r.id)) continue;
    const arr = byType.get(r.room_type_id) ?? [];
    arr.push(r.id);
    byType.set(r.room_type_id, arr);
  }
  return byType;
}

async function rateFor(admin: SupabaseClient, property: Prop, roomTypeId: string, baseRate: number, checkIn: string): Promise<number> {
  // Prefer an active rate plan that covers the check-in date; else the base rate.
  const { data } = await admin
    .from("rate_plans")
    .select("rate, start_date, end_date")
    .eq("property_id", property.id)
    .eq("room_type_id", roomTypeId)
    .eq("is_active", true);
  const plan = (data ?? []).find((p: { start_date: string | null; end_date: string | null }) =>
    (!p.start_date || p.start_date <= checkIn) && (!p.end_date || p.end_date >= checkIn)
  ) as { rate: number } | undefined;
  return plan ? Number(plan.rate) : baseRate;
}

async function search(admin: SupabaseClient, property: Prop, d: Dates, adults: number) {
  const { data: types } = await admin
    .from("room_types")
    .select("id, name, description, base_rate, max_occupancy")
    .eq("property_id", property.id)
    .eq("is_active", true)
    .is("deleted_at", null);
  const avail = await availableRoomsByType(admin, property, d);

  const results = [];
  for (const t of (types ?? []) as { id: string; name: string; description: string | null; base_rate: number; max_occupancy: number }[]) {
    const count = (avail.get(t.id) ?? []).length;
    if (count === 0 || t.max_occupancy < adults) continue;
    const rate = await rateFor(admin, property, t.id, Number(t.base_rate), d.checkIn);
    results.push({
      room_type_id: t.id,
      name: t.name,
      description: t.description,
      max_occupancy: t.max_occupancy,
      available_count: count,
      nightly_rate: rate,
      nights: d.nights,
      total: rate * d.nights,
    });
  }
  results.sort((a, b) => a.nightly_rate - b.nightly_rate);
  return {
    property: { id: property.id, name: property.name, currency: property.currency ?? "NGN" },
    check_in: d.checkIn, check_out: d.checkOut, nights: d.nights, adults,
    room_types: results,
  };
}

async function book(admin: SupabaseClient, property: Prop, d: Dates, body: Record<string, unknown>) {
  const roomTypeId = String(body.room_type_id || "");
  const guest = (body.guest ?? {}) as { full_name?: string; email?: string; phone?: string };
  const adults = Number(body.adults) || 1;
  const children = Number(body.children) || 0;
  if (!roomTypeId) return { error: "Please choose a room type." };
  if (!guest.full_name?.trim() || !guest.email?.trim()) return { error: "Your name and email are required to book." };

  // Re-check availability at the moment of booking.
  const avail = await availableRoomsByType(admin, property, d);
  const roomId = (avail.get(roomTypeId) ?? [])[0];
  if (!roomId) return { error: "Sorry — that room type just sold out for those dates." };

  const { data: type } = await admin.from("room_types").select("base_rate, name").eq("id", roomTypeId).maybeSingle();
  const baseRate = Number((type as { base_rate: number } | null)?.base_rate ?? 0);
  const rate = await rateFor(admin, property, roomTypeId, baseRate, d.checkIn);
  const total = rate * d.nights;

  // Find or create the guest within this organisation.
  let guestId: string;
  const { data: existing } = await admin
    .from("guests").select("id").eq("organization_id", property.organization_id).eq("email", guest.email.trim()).maybeSingle();
  if (existing) {
    guestId = (existing as { id: string }).id;
  } else {
    const { data: created, error: gErr } = await admin
      .from("guests")
      .insert({ organization_id: property.organization_id, full_name: guest.full_name.trim(), email: guest.email.trim(), phone: guest.phone?.trim() || null })
      .select("id").single();
    if (gErr) throw gErr;
    guestId = (created as { id: string }).id;
  }

  const reference = "WEB-" + Date.now().toString(36).toUpperCase();
  const { data: reservation, error: rErr } = await admin
    .from("reservations")
    .insert({
      organization_id: property.organization_id,
      property_id: property.id,
      guest_id: guestId,
      reference,
      status: "confirmed",
      source: "online",
      check_in_date: d.checkIn,
      check_out_date: d.checkOut,
      adults, children,
      total_amount: total,
      paid_amount: 0,
    })
    .select("id").single();
  if (rErr) throw rErr;
  const reservationId = (reservation as { id: string }).id;

  const { error: rrErr } = await admin.from("reservation_rooms").insert({
    organization_id: property.organization_id,
    reservation_id: reservationId,
    room_id: roomId,
    room_type_id: roomTypeId,
    rate,
    check_in_date: d.checkIn,
    check_out_date: d.checkOut,
    status: "confirmed",
  });
  if (rrErr) throw rrErr;

  return {
    reference,
    room_type: (type as { name: string } | null)?.name ?? "Room",
    check_in: d.checkIn,
    check_out: d.checkOut,
    nights: d.nights,
    total,
    currency: property.currency ?? "NGN",
  };
}
