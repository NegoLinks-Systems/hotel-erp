// ============================================================================
// DATA HOOKS — React Query bindings over Supabase. This file shows the canonical
// pattern (query keys, typed selects, mutations, cache invalidation) that every
// other module in the app reuses. RLS scopes all rows to the caller's org.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface Reservation {
  id: string;
  reference: string;
  status: string;
  source: string;
  check_in_date: string;
  check_out_date: string;
  adults: number;
  children: number;
  total_amount: number;
  paid_amount: number;
  guest: { id: string; full_name: string; phone: string | null } | null;
}

const keys = {
  reservations: (propertyId: string, filters?: Record<string, unknown>) =>
    ["reservations", propertyId, filters ?? {}] as const,
  dashboard: (propertyId: string) => ["dashboard", propertyId] as const,
};

// ---- Reservations ----------------------------------------------------------
export function useReservations(propertyId: string, status?: string) {
  return useQuery({
    queryKey: keys.reservations(propertyId, { status }),
    enabled: !!propertyId,
    queryFn: async (): Promise<Reservation[]> => {
      let q = supabase
        .from("reservations")
        .select(
          "id, reference, status, source, check_in_date, check_out_date, adults, children, total_amount, paid_amount, guest:guests(id, full_name, phone)"
        )
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("check_in_date", { ascending: false })
        .limit(200);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Reservation[];
    },
  });
}

export function useCreateReservation(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      guest_id: string;
      check_in_date: string;
      check_out_date: string;
      adults: number;
      children: number;
      source: string;
      total_amount: number;
      special_requests?: string;
    }) => {
      const reference = "RSV-" + Date.now().toString(36).toUpperCase();
      const { data, error } = await supabase
        .from("reservations")
        .insert({ ...input, property_id: propertyId, reference, status: "confirmed" })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reservations", propertyId] });
      qc.invalidateQueries({ queryKey: keys.dashboard(propertyId) });
    },
  });
}

export function useUpdateReservationStatus(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("reservations")
        .update({ status })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reservations", propertyId] }),
  });
}

// ---- Executive dashboard metrics -------------------------------------------
export interface DashboardMetrics {
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  occupancyRate: number;
  checkedInGuests: number;
  arrivalsToday: number;
  revenueToday: number;
  revenueMonth: number;
}

export function useDashboardMetrics(propertyId: string) {
  return useQuery({
    queryKey: keys.dashboard(propertyId),
    enabled: !!propertyId,
    refetchInterval: 60_000,
    queryFn: async (): Promise<DashboardMetrics> => {
      const today = new Date().toISOString().slice(0, 10);
      const monthStart = today.slice(0, 8) + "01";

      const [rooms, openStays, arrivals, payToday, payMonth] = await Promise.all([
        supabase.from("rooms").select("status", { count: "exact" })
          .eq("property_id", propertyId).is("deleted_at", null),
        supabase.from("stays").select("id", { count: "exact", head: true })
          .eq("property_id", propertyId).is("checked_out_at", null),
        supabase.from("reservations").select("id", { count: "exact", head: true })
          .eq("property_id", propertyId).eq("check_in_date", today)
          .in("status", ["confirmed", "pending"]),
        supabase.from("payments").select("amount")
          .eq("property_id", propertyId).gte("paid_at", today + "T00:00:00Z"),
        supabase.from("payments").select("amount")
          .eq("property_id", propertyId).gte("paid_at", monthStart + "T00:00:00Z"),
      ]);

      const roomRows = (rooms.data ?? []) as { status: string }[];
      const totalRooms = roomRows.length;
      const occupiedRooms = roomRows.filter((r) =>
        r.status === "occupied" || r.status === "reserved").length;
      const availableRooms = roomRows.filter((r) => r.status === "available").length;
      const sum = (rows: { amount: number }[] | null) =>
        (rows ?? []).reduce((a, r) => a + Number(r.amount), 0);

      return {
        totalRooms,
        availableRooms,
        occupiedRooms,
        occupancyRate: totalRooms ? Math.round((occupiedRooms / totalRooms) * 100) : 0,
        checkedInGuests: openStays.count ?? 0,
        arrivalsToday: arrivals.count ?? 0,
        revenueToday: sum(payToday.data as { amount: number }[]),
        revenueMonth: sum(payMonth.data as { amount: number }[]),
      };
    },
  });
}
