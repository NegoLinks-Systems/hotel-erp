// ============================================================================
// POS — point of sale. This schema has no menu/order tables by design; sales
// flow through the same invoices/invoice_items/payments the Finance module
// uses. So POS is a charge terminal with two checkout paths:
//
//   • Charge to room — posts the cart to an in-house guest's folio as an
//     issued invoice they settle at check-out.
//   • Pay now — creates a paid invoice plus a payment in one go (the payment
//     lands in the same table the Executive Dashboard reads for revenue).
//
// A small quick-items palette (tap to add to cart) is persisted in the
// property's `settings` JSON under `pos_items`, so no schema change is needed.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface PosItem { name: string; price: number }
export interface CartLine { name: string; price: number; qty: number }

export const POS_METHODS = ["cash", "card", "pos", "wallet", "bank_transfer"] as const;

// ---- Quick-items palette (stored in properties.settings.pos_items) ----------
export function usePosItems(propertyId: string) {
  return useQuery({
    queryKey: ["pos-items", propertyId],
    enabled: !!propertyId,
    queryFn: async (): Promise<PosItem[]> => {
      const { data, error } = await supabase
        .from("properties")
        .select("settings")
        .eq("id", propertyId)
        .maybeSingle();
      if (error) throw error;
      const settings = ((data as { settings?: Record<string, unknown> } | null)?.settings) ?? {};
      const items = (settings.pos_items as PosItem[] | undefined) ?? [];
      return Array.isArray(items) ? items : [];
    },
  });
}

export function useSavePosItems(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (items: PosItem[]) => {
      // Merge into existing settings so we don't clobber other keys.
      const { data, error } = await supabase
        .from("properties").select("settings").eq("id", propertyId).maybeSingle();
      if (error) throw error;
      const settings = ((data as { settings?: Record<string, unknown> } | null)?.settings) ?? {};
      const { error: upErr } = await supabase
        .from("properties")
        .update({ settings: { ...settings, pos_items: items } })
        .eq("id", propertyId);
      if (upErr) throw upErr;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pos-items", propertyId] }),
  });
}

// ---- Checkout helpers -------------------------------------------------------
function cartTotal(cart: CartLine[]) {
  return cart.reduce((a, l) => a + l.price * l.qty, 0);
}

function itemRows(organizationId: string, invoiceId: string, cart: CartLine[]) {
  return cart.map((l) => ({
    organization_id: organizationId,
    invoice_id: invoiceId,
    description: l.name,
    quantity: l.qty,
    unit_price: l.price,
    tax_rate: 0,
    line_total: l.price * l.qty,
  }));
}

// Charge the cart to an in-house guest's folio (issued invoice, settled later).
export function usePostFolioCharge(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      guest_id: string;
      reservation_id?: string;
      cart: CartLine[];
      note?: string;
    }) => {
      const total = cartTotal(input.cart);
      const { data: inv, error } = await supabase
        .from("invoices")
        .insert({
          organization_id: input.organization_id,
          property_id: propertyId,
          guest_id: input.guest_id,
          reservation_id: input.reservation_id,
          invoice_number: "POS-" + Date.now().toString(36).toUpperCase(),
          status: "issued",
          subtotal: total, tax_amount: 0, discount_amount: 0, total, amount_paid: 0,
          notes: input.note,
        })
        .select("id")
        .single();
      if (error) throw error;
      const invoiceId = (inv as { id: string }).id;
      const { error: itemErr } = await supabase
        .from("invoice_items").insert(itemRows(input.organization_id, invoiceId, input.cart));
      if (itemErr) throw itemErr;
      return invoiceId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices", propertyId] });
      qc.invalidateQueries({ queryKey: ["finance-summary", propertyId] });
    },
  });
}

// Immediate sale: paid invoice + payment in one operation.
export function usePosSale(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      cart: CartLine[];
      method: string;
      guest_id?: string;
      received_by?: string;
    }) => {
      const total = cartTotal(input.cart);
      const { data: inv, error } = await supabase
        .from("invoices")
        .insert({
          organization_id: input.organization_id,
          property_id: propertyId,
          guest_id: input.guest_id,
          invoice_number: "POS-" + Date.now().toString(36).toUpperCase(),
          status: "paid",
          subtotal: total, tax_amount: 0, discount_amount: 0, total, amount_paid: total,
        })
        .select("id")
        .single();
      if (error) throw error;
      const invoiceId = (inv as { id: string }).id;

      const { error: itemErr } = await supabase
        .from("invoice_items").insert(itemRows(input.organization_id, invoiceId, input.cart));
      if (itemErr) throw itemErr;

      const { error: payErr } = await supabase.from("payments").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        invoice_id: invoiceId,
        guest_id: input.guest_id,
        amount: total,
        method: input.method,
        status: "paid",
        received_by: input.received_by,
      });
      if (payErr) throw payErr;
      return invoiceId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices", propertyId] });
      qc.invalidateQueries({ queryKey: ["finance-summary", propertyId] });
      qc.invalidateQueries({ queryKey: ["dashboard", propertyId] });
    },
  });
}
