// ============================================================================
// INVENTORY & PROCUREMENT — two linked areas behind one module.
//
//  • Stock: items with a reorder level, plus an append-only transaction ledger.
//    Every quantity change is recorded as an inventory_transaction (purchase /
//    issue / adjustment / wastage) AND applied to the item's running quantity,
//    so on-hand stock and its history can never disagree.
//  • Procurement: suppliers, purchase orders, and PO line items. "Receiving" a
//    PO walks its lines, bumps the linked stock items, writes purchase
//    transactions, and advances the PO status — closing the loop back to stock.
//
// ATOMICITY: stock adjustment (ledger + quantity) and PO receiving (many stock
// updates + ledger rows + status) are multi-write. Same as elsewhere, fold each
// into a SECURITY DEFINER Postgres function for production.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export const PO_STATUSES = ["draft", "submitted", "approved", "received", "partially_received", "cancelled"] as const;
export const STOCK_REASONS = ["purchase", "issue", "adjustment", "wastage"] as const;

export interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  quantity: number;
  reorder_level: number;
  unit_cost: number;
}

export interface Supplier {
  id: string;
  name: string;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
}

export interface PurchaseOrderRow {
  id: string;
  po_number: string;
  status: string;
  expected_date: string | null;
  total: number;
  supplier: { name: string } | null;
}

export interface POItem {
  id: string;
  item_id: string | null;
  description: string;
  quantity: number;
  received_qty: number;
  unit_cost: number;
  line_total: number;
}

export interface PurchaseOrderDetail extends PurchaseOrderRow {
  notes: string | null;
  items: POItem[];
}

// ---- Stock items ------------------------------------------------------------
export function useInventoryItems(propertyId: string, lowOnly = false) {
  return useQuery({
    queryKey: ["inventory", propertyId, lowOnly ? "low" : "all"],
    enabled: !!propertyId,
    queryFn: async (): Promise<InventoryItem[]> => {
      const { data, error } = await supabase
        .from("inventory_items")
        .select("id, name, sku, category, unit, quantity, reorder_level, unit_cost")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("name", { ascending: true })
        .limit(500);
      if (error) throw error;
      let rows = (data ?? []) as unknown as InventoryItem[];
      if (lowOnly) rows = rows.filter((r) => Number(r.quantity) <= Number(r.reorder_level));
      return rows;
    },
  });
}

export function useCreateInventoryItem(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      name: string;
      sku?: string;
      category?: string;
      unit: string;
      quantity: number;
      reorder_level: number;
      unit_cost: number;
    }) => {
      const { error } = await supabase
        .from("inventory_items")
        .insert({ ...input, property_id: propertyId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["inventory", propertyId] }),
  });
}

// Adjust stock: write a ledger entry and apply it to the running quantity.
export function useAdjustStock(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      item_id: string;
      current_quantity: number;
      change: number;          // +received / -issued
      reason: string;
      created_by?: string;
    }) => {
      const { error: txnErr } = await supabase.from("inventory_transactions").insert({
        organization_id: input.organization_id,
        item_id: input.item_id,
        change: input.change,
        reason: input.reason,
        created_by: input.created_by,
      });
      if (txnErr) throw txnErr;

      const newQty = Number(input.current_quantity) + Number(input.change);
      const { error: itemErr } = await supabase
        .from("inventory_items")
        .update({ quantity: newQty })
        .eq("id", input.item_id);
      if (itemErr) throw itemErr;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["inventory", propertyId] }),
  });
}

// ---- Suppliers --------------------------------------------------------------
export function useSuppliers(organizationId: string) {
  return useQuery({
    queryKey: ["suppliers", organizationId],
    enabled: !!organizationId,
    queryFn: async (): Promise<Supplier[]> => {
      const { data, error } = await supabase
        .from("suppliers")
        .select("id, name, contact_person, email, phone")
        .eq("organization_id", organizationId)
        .is("deleted_at", null)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as Supplier[];
    },
  });
}

export function useCreateSupplier(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string; contact_person?: string; email?: string; phone?: string; address?: string;
    }) => {
      const { error } = await supabase
        .from("suppliers")
        .insert({ ...input, organization_id: organizationId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["suppliers", organizationId] }),
  });
}

// ---- Purchase orders --------------------------------------------------------
export function usePurchaseOrders(propertyId: string, status?: string) {
  return useQuery({
    queryKey: ["purchase-orders", propertyId, status ?? ""],
    enabled: !!propertyId,
    queryFn: async (): Promise<PurchaseOrderRow[]> => {
      let q = supabase
        .from("purchase_orders")
        .select("id, po_number, status, expected_date, total, supplier:suppliers(name)")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as PurchaseOrderRow[];
    },
  });
}

export function usePurchaseOrder(poId: string | null) {
  return useQuery({
    queryKey: ["purchase-order", poId],
    enabled: !!poId,
    queryFn: async (): Promise<PurchaseOrderDetail> => {
      const { data, error } = await supabase
        .from("purchase_orders")
        .select(
          "id, po_number, status, expected_date, total, notes, supplier:suppliers(name), items:purchase_order_items(id, item_id, description, quantity, received_qty, unit_cost, line_total)"
        )
        .eq("id", poId as string)
        .single();
      if (error) throw error;
      return data as unknown as PurchaseOrderDetail;
    },
  });
}

export interface DraftPOLine {
  item_id: string | null;
  description: string;
  quantity: number;
  unit_cost: number;
}

export function useCreatePurchaseOrder(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      supplier_id?: string;
      expected_date?: string;
      notes?: string;
      lines: DraftPOLine[];
    }) => {
      const total = input.lines.reduce((a, l) => a + l.quantity * l.unit_cost, 0);
      const po_number = "PO-" + Date.now().toString(36).toUpperCase();

      const { data: po, error: poErr } = await supabase
        .from("purchase_orders")
        .insert({
          organization_id: input.organization_id,
          property_id: propertyId,
          supplier_id: input.supplier_id,
          po_number,
          status: "submitted",
          expected_date: input.expected_date,
          notes: input.notes,
          total,
        })
        .select("id")
        .single();
      if (poErr) throw poErr;

      const poId = (po as { id: string }).id;
      const items = input.lines.map((l) => ({
        organization_id: input.organization_id,
        purchase_order_id: poId,
        item_id: l.item_id,
        description: l.description,
        quantity: l.quantity,
        received_qty: 0,
        unit_cost: l.unit_cost,
        line_total: l.quantity * l.unit_cost,
      }));
      const { error: itemErr } = await supabase.from("purchase_order_items").insert(items);
      if (itemErr) throw itemErr;
      return poId;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["purchase-orders", propertyId] }),
  });
}

// Receive a PO in full: bump stock for each linked item, write purchase
// transactions, mark lines received, and close the PO.
export function useReceivePurchaseOrder(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      po_id: string;
      items: POItem[];
      created_by?: string;
    }) => {
      const linkedIds = input.items.map((i) => i.item_id).filter(Boolean) as string[];

      // One read of current quantities for all linked items.
      const current: Record<string, number> = {};
      if (linkedIds.length) {
        const { data, error } = await supabase
          .from("inventory_items")
          .select("id, quantity")
          .in("id", linkedIds);
        if (error) throw error;
        for (const r of (data ?? []) as { id: string; quantity: number }[]) {
          current[r.id] = Number(r.quantity);
        }
      }

      for (const line of input.items) {
        const outstanding = Number(line.quantity) - Number(line.received_qty);
        if (outstanding <= 0) continue;

        // Mark the line fully received.
        const { error: lineErr } = await supabase
          .from("purchase_order_items")
          .update({ received_qty: line.quantity })
          .eq("id", line.id);
        if (lineErr) throw lineErr;

        if (line.item_id) {
          const newQty = (current[line.item_id] ?? 0) + outstanding;
          const { error: itemErr } = await supabase
            .from("inventory_items")
            .update({ quantity: newQty })
            .eq("id", line.item_id);
          if (itemErr) throw itemErr;
          current[line.item_id] = newQty;

          const { error: txnErr } = await supabase.from("inventory_transactions").insert({
            organization_id: input.organization_id,
            item_id: line.item_id,
            change: outstanding,
            reason: "purchase",
            reference_id: input.po_id,
            created_by: input.created_by,
          });
          if (txnErr) throw txnErr;
        }
      }

      const { error: poErr } = await supabase
        .from("purchase_orders")
        .update({ status: "received" })
        .eq("id", input.po_id);
      if (poErr) throw poErr;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["purchase-orders", propertyId] });
      qc.invalidateQueries({ queryKey: ["purchase-order", vars.po_id] });
      qc.invalidateQueries({ queryKey: ["inventory", propertyId] });
    },
  });
}
