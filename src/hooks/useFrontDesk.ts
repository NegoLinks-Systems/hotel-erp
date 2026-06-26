// ============================================================================
// FRONT DESK — the operational hub. Turns a confirmed reservation into a real
// occupancy (a `stays` row) at check-in, and closes it at check-out. Each
// action cascades across tables: check-in flips the room to 'occupied' and the
// reservation to 'checked_in'; check-out frees nothing automatically — it marks
// the room 'dirty' and drops a housekeeping task, so the room only returns to
// 'available' once it's been cleaned and inspected.
//
// NOTE ON ATOMICITY: these multi-table writes run as sequential client calls.
// That is fine for a single front-desk operator, but for production you should
// move check-in / check-out into a single SECURITY DEFINER Postgres function
// (RPC) so the steps commit or roll back together. The shape below maps 1:1 to
// such a function when you're ready.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

function today() {
  return new Date().toISOString().slice(0, 10);
}

// ---- Arrivals: confirmed reservations due to check in -----------------------
export interface Arrival {
  id: string;
  reference: string;
  check_in_date: string;
  check_out_date: string;
  adults: number;
  children: number;
  guest: { id: string; full_name: string; phone: string | null } | null;
  // A room may already be allocated on the reservation; if so we pre-select it.
  reservation_rooms: { room_id: string | null }[];
}

export function useArrivals(propertyId: string) {
  return useQuery({
    queryKey: ["frontdesk", "arrivals", propertyId],
    enabled: !!propertyId,
    queryFn: async (): Promise<Arrival[]> => {
      const { data, error } = await supabase
        .from("reservations")
        .select(
          "id, reference, check_in_date, check_out_date, adults, children, guest:guests(id, full_name, phone), reservation_rooms(room_id)"
        )
        .eq("property_id", propertyId)
        .eq("status", "confirmed")
        .lte("check_in_date", today())
        .is("deleted_at", null)
        .order("check_in_date", { ascending: true })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Arrival[];
    },
  });
}

// ---- In-house: open stays ---------------------------------------------------
export interface InHouseStay {
  id: string;
  checked_in_at: string;
  key_card_no: string | null;
  guest: { id: string; full_name: string; phone: string | null } | null;
  room: { id: string; room_number: string } | null;
  reservation: { id: string; reference: string; check_out_date: string } | null;
}

export function useInHouse(propertyId: string) {
  return useQuery({
    queryKey: ["frontdesk", "inhouse", propertyId],
    enabled: !!propertyId,
    queryFn: async (): Promise<InHouseStay[]> => {
      const { data, error } = await supabase
        .from("stays")
        .select(
          "id, checked_in_at, key_card_no, guest:guests(id, full_name, phone), room:rooms(id, room_number), reservation:reservations(id, reference, check_out_date)"
        )
        .eq("property_id", propertyId)
        .is("checked_out_at", null)
        .order("checked_in_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as unknown as InHouseStay[];
    },
  });
}

// ---- Available rooms for assignment ----------------------------------------
export function useAvailableRooms(propertyId: string) {
  return useQuery({
    queryKey: ["frontdesk", "available-rooms", propertyId],
    enabled: !!propertyId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rooms")
        .select("id, room_number, room_type:room_types(name)")
        .eq("property_id", propertyId)
        .eq("status", "available")
        .is("deleted_at", null)
        .order("room_number", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as {
        id: string; room_number: string; room_type: { name: string } | null;
      }[];
    },
  });
}

// ---- Check in ---------------------------------------------------------------
export function useCheckIn(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      reservation_id: string;
      guest_id: string;
      room_id: string;
      checked_in_by?: string;
      key_card_no?: string;
    }) => {
      // 1) Create the occupancy record.
      const { error: stayErr } = await supabase.from("stays").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        reservation_id: input.reservation_id,
        guest_id: input.guest_id,
        room_id: input.room_id,
        checked_in_by: input.checked_in_by,
        key_card_no: input.key_card_no,
      });
      if (stayErr) throw stayErr;

      // 2) Advance the reservation.
      const { error: resErr } = await supabase
        .from("reservations")
        .update({ status: "checked_in" })
        .eq("id", input.reservation_id);
      if (resErr) throw resErr;

      // 3) Occupy the room.
      const { error: roomErr } = await supabase
        .from("rooms")
        .update({ status: "occupied" })
        .eq("id", input.room_id);
      if (roomErr) throw roomErr;
    },
    onSuccess: () => invalidateFrontDesk(qc, propertyId),
  });
}

// ---- Check out --------------------------------------------------------------
export function useCheckOut(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      stay_id: string;
      room_id: string;
      reservation_id: string | null;
      checked_out_by?: string;
    }) => {
      // 1) Close the stay.
      const { error: stayErr } = await supabase
        .from("stays")
        .update({ checked_out_at: new Date().toISOString(), checked_out_by: input.checked_out_by })
        .eq("id", input.stay_id);
      if (stayErr) throw stayErr;

      // 2) Advance the reservation (if this stay came from one).
      if (input.reservation_id) {
        const { error: resErr } = await supabase
          .from("reservations")
          .update({ status: "checked_out" })
          .eq("id", input.reservation_id);
        if (resErr) throw resErr;
      }

      // 3) Mark the room dirty — it isn't sellable again until cleaned.
      const { error: roomErr } = await supabase
        .from("rooms")
        .update({ status: "dirty" })
        .eq("id", input.room_id);
      if (roomErr) throw roomErr;

      // 4) Queue housekeeping so the room re-enters the available pool properly.
      const { error: hkErr } = await supabase.from("housekeeping_tasks").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        room_id: input.room_id,
        task_type: "cleaning",
        priority: "high",
        status: "pending",
      });
      if (hkErr) throw hkErr;
    },
    onSuccess: () => invalidateFrontDesk(qc, propertyId),
  });
}

function invalidateFrontDesk(qc: ReturnType<typeof useQueryClient>, propertyId: string) {
  qc.invalidateQueries({ queryKey: ["frontdesk"] });
  qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
  qc.invalidateQueries({ queryKey: ["reservations", propertyId] });
  qc.invalidateQueries({ queryKey: ["housekeeping", propertyId] });
  qc.invalidateQueries({ queryKey: ["dashboard", propertyId] });
}
