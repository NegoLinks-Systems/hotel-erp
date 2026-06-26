// ============================================================================
// MAINTENANCE — work orders and the asset register.
//
// Work orders tie back to Rooms: raising one against a room can take the room
// out of service (status → 'maintenance'), and completing it can return the
// room to the sellable pool (status → 'available'). That keeps the room board,
// the dashboard occupancy figure, and the maintenance queue in agreement.
//
// ATOMICITY: create / complete touch both work_orders and (optionally) rooms.
// As elsewhere, fold each into a SECURITY DEFINER Postgres function for prod.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export const WORK_ORDER_STATUSES = ["open", "assigned", "in_progress", "on_hold", "completed", "cancelled"] as const;
export const WO_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export interface WorkOrder {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  scheduled_for: string | null;
  completed_at: string | null;
  cost: number | null;
  room: { id: string; room_number: string } | null;
  asset: { id: string; name: string } | null;
}

export interface Asset {
  id: string;
  name: string;
  asset_tag: string | null;
  category: string | null;
  location: string | null;
  purchase_date: string | null;
  warranty_expiry: string | null;
  status: string;
}

// ---- Work orders ------------------------------------------------------------
export function useWorkOrders(propertyId: string, status?: string) {
  return useQuery({
    queryKey: ["work-orders", propertyId, status ?? ""],
    enabled: !!propertyId,
    queryFn: async (): Promise<WorkOrder[]> => {
      let q = supabase
        .from("work_orders")
        .select("id, title, description, status, priority, scheduled_for, completed_at, cost, room:rooms(id, room_number), asset:assets(id, name)")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as WorkOrder[];
    },
  });
}

export function useCreateWorkOrder(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      title: string;
      description?: string;
      priority: string;
      room_id?: string;
      asset_id?: string;
      scheduled_for?: string;
      reported_by?: string;
      take_room_out_of_service?: boolean;
    }) => {
      const { error } = await supabase.from("work_orders").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        title: input.title,
        description: input.description,
        priority: input.priority,
        room_id: input.room_id,
        asset_id: input.asset_id,
        scheduled_for: input.scheduled_for,
        reported_by: input.reported_by,
        status: "open",
      });
      if (error) throw error;

      if (input.room_id && input.take_room_out_of_service) {
        const { error: roomErr } = await supabase
          .from("rooms").update({ status: "maintenance" }).eq("id", input.room_id);
        if (roomErr) throw roomErr;
      }
    },
    onSuccess: () => invalidate(qc, propertyId),
  });
}

export function useUpdateWorkOrderStatus(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("work_orders").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["work-orders", propertyId] }),
  });
}

export function useCompleteWorkOrder(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      cost?: number;
      room_id?: string | null;
      return_room_to_service?: boolean;
    }) => {
      const { error } = await supabase
        .from("work_orders")
        .update({ status: "completed", completed_at: new Date().toISOString(), cost: input.cost ?? null })
        .eq("id", input.id);
      if (error) throw error;

      if (input.room_id && input.return_room_to_service) {
        const { error: roomErr } = await supabase
          .from("rooms").update({ status: "available" }).eq("id", input.room_id);
        if (roomErr) throw roomErr;
      }
    },
    onSuccess: () => invalidate(qc, propertyId),
  });
}

// ---- Assets -----------------------------------------------------------------
export function useAssets(propertyId: string) {
  return useQuery({
    queryKey: ["assets", propertyId],
    enabled: !!propertyId,
    queryFn: async (): Promise<Asset[]> => {
      const { data, error } = await supabase
        .from("assets")
        .select("id, name, asset_tag, category, location, purchase_date, warranty_expiry, status")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Asset[];
    },
  });
}

export function useCreateAsset(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      name: string;
      asset_tag?: string;
      category?: string;
      location?: string;
      purchase_date?: string;
      warranty_expiry?: string;
    }) => {
      const { error } = await supabase
        .from("assets")
        .insert({ ...input, property_id: propertyId, status: "active" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["assets", propertyId] }),
  });
}

function invalidate(qc: ReturnType<typeof useQueryClient>, propertyId: string) {
  qc.invalidateQueries({ queryKey: ["work-orders", propertyId] });
  qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
  qc.invalidateQueries({ queryKey: ["dashboard", propertyId] });
}
