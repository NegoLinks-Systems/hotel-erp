// ============================================================================
// FINANCE — folios, invoices, line items, and payments. Money math lives here:
// each line's total is qty × unit price; tax is summed per line; an invoice's
// status is derived from how much has been paid against its total. Recording a
// payment also lands in the `payments` table, which is exactly what the
// Executive Dashboard reads for its revenue figures — so collections show up
// live on the dashboard.
//
// ATOMICITY: recording a payment is two writes (insert payment + update the
// invoice's paid amount/status). As with check-in, production should fold this
// into one SECURITY DEFINER Postgres function so they commit together.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export const INVOICE_STATUSES = ["draft", "issued", "partial", "paid", "void", "refunded"] as const;
export const PAYMENT_METHODS = ["cash", "card", "bank_transfer", "pos", "online", "wallet", "cheque"] as const;

export interface InvoiceListRow {
  id: string;
  invoice_number: string;
  status: string;
  issue_date: string;
  due_date: string | null;
  total: number;
  amount_paid: number;
  currency: string;
  guest: { full_name: string } | null;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  line_total: number;
}

export interface InvoicePayment {
  id: string;
  amount: number;
  method: string;
  status: string;
  reference: string | null;
  paid_at: string;
}

export interface InvoiceDetail extends InvoiceListRow {
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  notes: string | null;
  reservation_id: string | null;
  items: InvoiceItem[];
  payments: InvoicePayment[];
}

// Draft line item used by the create-invoice form.
export interface DraftLine {
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
}

export function computeTotals(lines: DraftLine[], discount = 0) {
  const subtotal = lines.reduce((a, l) => a + l.quantity * l.unit_price, 0);
  const tax = lines.reduce((a, l) => a + (l.quantity * l.unit_price * l.tax_rate) / 100, 0);
  const total = Math.max(0, subtotal + tax - discount);
  return { subtotal, tax, total };
}

// ---- List + summary ---------------------------------------------------------
export function useInvoices(propertyId: string, status?: string) {
  return useQuery({
    queryKey: ["invoices", propertyId, status ?? ""],
    enabled: !!propertyId,
    queryFn: async (): Promise<InvoiceListRow[]> => {
      let q = supabase
        .from("invoices")
        .select("id, invoice_number, status, issue_date, due_date, total, amount_paid, currency, guest:guests(full_name)")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("issue_date", { ascending: false })
        .limit(300);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as InvoiceListRow[];
    },
  });
}

export interface FinanceSummary {
  outstanding: number;
  collected: number;
  invoicedCount: number;
  overdueCount: number;
}

export function useFinanceSummary(propertyId: string) {
  return useQuery({
    queryKey: ["finance-summary", propertyId],
    enabled: !!propertyId,
    refetchInterval: 60_000,
    queryFn: async (): Promise<FinanceSummary> => {
      const { data, error } = await supabase
        .from("invoices")
        .select("total, amount_paid, status, due_date")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .not("status", "in", "(void,refunded)");
      if (error) throw error;
      const rows = (data ?? []) as { total: number; amount_paid: number; status: string; due_date: string | null }[];
      const today = new Date().toISOString().slice(0, 10);
      let outstanding = 0, collected = 0, overdueCount = 0;
      for (const r of rows) {
        const bal = Number(r.total) - Number(r.amount_paid);
        outstanding += Math.max(0, bal);
        collected += Number(r.amount_paid);
        if (bal > 0.005 && r.due_date && r.due_date < today) overdueCount += 1;
      }
      return { outstanding, collected, invoicedCount: rows.length, overdueCount };
    },
  });
}

// ---- Single invoice with items + payments ----------------------------------
export function useInvoice(invoiceId: string | null) {
  return useQuery({
    queryKey: ["invoice", invoiceId],
    enabled: !!invoiceId,
    queryFn: async (): Promise<InvoiceDetail> => {
      const { data, error } = await supabase
        .from("invoices")
        .select(
          "id, invoice_number, status, issue_date, due_date, total, amount_paid, currency, subtotal, tax_amount, discount_amount, notes, reservation_id, guest:guests(full_name), items:invoice_items(id, description, quantity, unit_price, tax_rate, line_total), payments(id, amount, method, status, reference, paid_at)"
        )
        .eq("id", invoiceId as string)
        .single();
      if (error) throw error;
      return data as unknown as InvoiceDetail;
    },
  });
}

// ---- Create invoice (header + lines) ---------------------------------------
export function useCreateInvoice(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      guest_id?: string;
      reservation_id?: string;
      due_date?: string;
      notes?: string;
      discount_amount?: number;
      lines: DraftLine[];
      status?: string;
    }) => {
      const discount = input.discount_amount ?? 0;
      const { subtotal, tax, total } = computeTotals(input.lines, discount);
      const invoice_number = "INV-" + Date.now().toString(36).toUpperCase();

      const { data: inv, error: invErr } = await supabase
        .from("invoices")
        .insert({
          organization_id: input.organization_id,
          property_id: propertyId,
          guest_id: input.guest_id,
          reservation_id: input.reservation_id,
          invoice_number,
          status: input.status ?? "issued",
          subtotal,
          tax_amount: tax,
          discount_amount: discount,
          total,
          amount_paid: 0,
          due_date: input.due_date,
          notes: input.notes,
        })
        .select("id")
        .single();
      if (invErr) throw invErr;

      const invoiceId = (inv as { id: string }).id;
      const items = input.lines.map((l) => ({
        organization_id: input.organization_id,
        invoice_id: invoiceId,
        description: l.description,
        quantity: l.quantity,
        unit_price: l.unit_price,
        tax_rate: l.tax_rate,
        line_total: l.quantity * l.unit_price,
      }));
      const { error: itemErr } = await supabase.from("invoice_items").insert(items);
      if (itemErr) throw itemErr;

      return invoiceId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices", propertyId] });
      qc.invalidateQueries({ queryKey: ["finance-summary", propertyId] });
    },
  });
}

// ---- Record a payment against an invoice -----------------------------------
export function useRecordPayment(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      invoice_id: string;
      guest_id?: string;
      amount: number;
      method: string;
      reference?: string;
      received_by?: string;
      // current invoice figures, to derive the new status without a re-read
      invoice_total: number;
      invoice_paid: number;
    }) => {
      const { error: payErr } = await supabase.from("payments").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        invoice_id: input.invoice_id,
        guest_id: input.guest_id,
        amount: input.amount,
        method: input.method,
        status: "paid",
        reference: input.reference,
        received_by: input.received_by,
      });
      if (payErr) throw payErr;

      const newPaid = Number(input.invoice_paid) + Number(input.amount);
      const fullyPaid = newPaid + 0.005 >= Number(input.invoice_total);
      const { error: invErr } = await supabase
        .from("invoices")
        .update({ amount_paid: newPaid, status: fullyPaid ? "paid" : "partial" })
        .eq("id", input.invoice_id);
      if (invErr) throw invErr;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["invoices", propertyId] });
      qc.invalidateQueries({ queryKey: ["finance-summary", propertyId] });
      qc.invalidateQueries({ queryKey: ["invoice", vars.invoice_id] });
      qc.invalidateQueries({ queryKey: ["dashboard", propertyId] });
    },
  });
}
