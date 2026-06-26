// ============================================================================
// HOUSEKEEPING — task board. Each task targets a room; completing an inspection
// flips the room back to 'available'. Same hook pattern as the rest of the app.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface HousekeepingTask {
  id: string;
  task_type: string;
  status: string;
  priority: string;
  notes: string | null;
  scheduled_for: string | null;
  completed_at: string | null;
  room: { id: string; room_number: string } | null;
}

export const HK_STATUSES = ["pending", "in_progress", "completed", "inspected", "failed"] as const;
export const HK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

const keys = {
  tasks: (propertyId: string, status?: string) => ["housekeeping", propertyId, status ?? ""] as const,
};

export function useHousekeepingTasks(propertyId: string, status?: string) {
  return useQuery({
    queryKey: keys.tasks(propertyId, status),
    enabled: !!propertyId,
    queryFn: async (): Promise<HousekeepingTask[]> => {
      let q = supabase
        .from("housekeeping_tasks")
        .select("id, task_type, status, priority, notes, scheduled_for, completed_at, room:rooms(id, room_number)")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("scheduled_for", { ascending: true, nullsFirst: false })
        .limit(300);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as HousekeepingTask[];
    },
  });
}

export function useCreateHousekeepingTask(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      room_id: string;
      task_type: string;
      priority: string;
      notes?: string;
      scheduled_for?: string;
    }) => {
      const { data, error } = await supabase
        .from("housekeeping_tasks")
        .insert({ ...input, property_id: propertyId, status: "pending" })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["housekeeping", propertyId] }),
  });
}

// Advancing a task can also move the room: starting work marks the room
// 'cleaning'; passing inspection marks it 'available'.
export function useAdvanceHousekeepingTask(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, roomId }: { id: string; status: string; roomId?: string }) => {
      const patch: Record<string, unknown> = { status };
      if (status === "completed" || status === "inspected") {
        patch.completed_at = new Date().toISOString();
      }
      const { error } = await supabase.from("housekeeping_tasks").update(patch).eq("id", id);
      if (error) throw error;

      if (roomId) {
        const roomStatus =
          status === "in_progress" ? "cleaning"
          : status === "inspected" ? "available"
          : status === "completed" ? "inspected"
          : null;
        if (roomStatus) {
          await supabase.from("rooms").update({ status: roomStatus }).eq("id", roomId);
        }
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["housekeeping", propertyId] });
      qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
      qc.invalidateQueries({ queryKey: ["dashboard", propertyId] });
    },
  });
}
