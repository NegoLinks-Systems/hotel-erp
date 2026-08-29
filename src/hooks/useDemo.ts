// ============================================================================
// DEMO DATA MANAGEMENT (NegoLinks Enterprise Standard §6) — Super-Admin only.
// Drives the guarded server-side RPCs. Delete/Reload only affect is_demo rows;
// real business data is never touched.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export type DemoScenario = "small" | "medium" | "large";

// Count of demo rows for the active property (drives the DEMO MODE banner).
export function useDemoStatus(propertyId: string | null, isSuperAdmin: boolean) {
  return useQuery({
    queryKey: ["demo-status", propertyId],
    enabled: !!propertyId && isSuperAdmin,
    refetchInterval: 30_000,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc("demo_data_status", { p_property_id: propertyId });
      if (error) throw error;
      return (data as number) ?? 0;
    },
  });
}

// Invalidate every module's cached data after a demo change.
function refreshAll(qc: ReturnType<typeof useQueryClient>) {
  ["demo-status", "dashboard", "reservations", "rooms", "guests", "finance-summary",
   "invoices", "housekeeping", "inventory", "report-summary", "employees",
   "incidents", "visitors"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

export function useLoadDemo(propertyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (scenario: DemoScenario) => {
      const { error } = await supabase.rpc("load_demo_data", { p_property_id: propertyId, p_scenario: scenario });
      if (error) throw error;
    },
    onSuccess: () => refreshAll(qc),
  });
}

export function useDeleteDemo(propertyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("delete_demo_data", { p_property_id: propertyId });
      if (error) throw error;
    },
    onSuccess: () => refreshAll(qc),
  });
}

export function useReloadDemo(propertyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (scenario: DemoScenario) => {
      const { error } = await supabase.rpc("reload_demo_data", { p_property_id: propertyId, p_scenario: scenario });
      if (error) throw error;
    },
    onSuccess: () => refreshAll(qc),
  });
}
