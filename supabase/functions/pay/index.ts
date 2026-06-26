// ============================================================================
// ONLINE PAYMENTS (edge function) — Paystack, the common gateway for ₦/NGN.
//
// Two actions:
//   init   → start a transaction for an invoice's outstanding balance and
//            return Paystack's hosted checkout URL.
//   verify → after the guest pays, confirm with Paystack and (idempotently)
//            record a payment against the invoice + update the folio balance.
//
// The browser never sees the secret key. Set it once:
//   supabase secrets set PAYSTACK_SECRET_KEY=sk_live_xxx
//   supabase functions deploy pay
// If the key is absent the function returns a clear "not configured" message,
// and the Guest Portal shows online payment as unavailable.
// ============================================================================
import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const secret = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!secret) return json({ error: "Online payments are not configured." }, 503);

  try {
    const body = await req.json();
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    if (body.action === "init") return json(await init(admin, secret, body));
    if (body.action === "verify") return json(await verify(admin, secret, body));
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Payment error." }, 500);
  }
});

async function init(admin: SupabaseClient, secret: string, body: Record<string, unknown>) {
  const invoiceId = String(body.invoice_id || "");
  const email = String(body.email || "");
  if (!invoiceId || !email) return { error: "Invoice and email are required." };

  const { data: inv } = await admin
    .from("invoices")
    .select("id, total, amount_paid, status, organization_id, property_id, guest_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (!inv) return { error: "Invoice not found." };

  const i = inv as { total: number; amount_paid: number; status: string };
  const balance = Number(i.total) - Number(i.amount_paid);
  if (balance <= 0) return { error: "This invoice is already settled." };

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      amount: Math.round(balance * 100), // kobo
      metadata: { invoice_id: invoiceId },
      callback_url: body.callback_url || undefined,
    }),
  });
  const out = await res.json();
  if (!out.status) return { error: out.message || "Could not start payment." };
  return { authorization_url: out.data.authorization_url, reference: out.data.reference, amount: balance };
}

async function verify(admin: SupabaseClient, secret: string, body: Record<string, unknown>) {
  const reference = String(body.reference || "");
  if (!reference) return { error: "Missing payment reference." };

  // Idempotency — if we've already recorded this reference, don't double-count.
  const { data: existing } = await admin.from("payments").select("id").eq("reference", reference).maybeSingle();
  if (existing) return { status: "success", already_recorded: true };

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const out = await res.json();
  if (!out.status || out.data?.status !== "success") {
    return { status: out.data?.status ?? "failed" };
  }

  const invoiceId = out.data.metadata?.invoice_id as string | undefined;
  const amount = Number(out.data.amount) / 100;
  if (!invoiceId) return { error: "Payment had no invoice reference." };

  const { data: inv } = await admin
    .from("invoices")
    .select("id, total, amount_paid, organization_id, property_id, guest_id")
    .eq("id", invoiceId)
    .maybeSingle();
  if (!inv) return { error: "Invoice not found." };
  const i = inv as { total: number; amount_paid: number; organization_id: string; property_id: string; guest_id: string | null };

  await admin.from("payments").insert({
    organization_id: i.organization_id,
    property_id: i.property_id,
    invoice_id: invoiceId,
    guest_id: i.guest_id,
    amount,
    method: "online",
    status: "paid",
    reference,
    gateway: "paystack",
  });

  const newPaid = Number(i.amount_paid) + amount;
  const status = newPaid >= Number(i.total) ? "paid" : "partial";
  await admin.from("invoices").update({ amount_paid: newPaid, status }).eq("id", invoiceId);

  return { status: "success", invoice_id: invoiceId, amount };
}
