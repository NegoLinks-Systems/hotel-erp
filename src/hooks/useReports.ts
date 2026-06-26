// ============================================================================
// REPORTS — read-only analytics over a date range, plus row sets for CSV export.
// Everything is derived from existing tables (reservations, payments, rooms,
// guests); nothing new is stored. Figures are property-scoped and RLS-safe.
// ============================================================================
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

const nights = (ci: string, co: string) => Math.max(0, Math.round((Date.parse(co) - Date.parse(ci)) / 86400000));
const daysInRange = (from: string, to: string) => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1);

export interface ReportSummary {
  reservations: number;
  roomNights: number;
  revenue: number;
  adr: number;            // average daily rate = revenue / room nights
  occupancyRate: number;  // room nights / (rooms × days)
  byStatus: Record<string, number>;
  byMethod: Record<string, number>;
}

export function useReportSummary(propertyId: string, from: string, to: string) {
  return useQuery({
    queryKey: ["report-summary", propertyId, from, to],
    enabled: !!propertyId && !!from && !!to,
    queryFn: async (): Promise<ReportSummary> => {
      const [res, pays, rooms] = await Promise.all([
        supabase.from("reservations").select("status, check_in_date, check_out_date")
          .eq("property_id", propertyId).gte("check_in_date", from).lte("check_in_date", to).limit(5000),
        supabase.from("payments").select("amount, method, status, created_at")
          .eq("property_id", propertyId).gte("created_at", from + "T00:00:00Z").lte("created_at", to + "T23:59:59Z").limit(5000),
        supabase.from("rooms").select("id", { count: "exact", head: true }).eq("property_id", propertyId).is("deleted_at", null),
      ]);

      const reservations = (res.data ?? []) as { status: string; check_in_date: string; check_out_date: string }[];
      const payments = ((pays.data ?? []) as { amount: number; method: string; status: string }[]).filter((p) => p.status === "paid");

      const roomNights = reservations
        .filter((r) => !["cancelled", "no_show"].includes(r.status))
        .reduce((a, r) => a + nights(r.check_in_date, r.check_out_date), 0);
      const revenue = payments.reduce((a, p) => a + Number(p.amount), 0);

      const byStatus: Record<string, number> = {};
      for (const r of reservations) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
      const byMethod: Record<string, number> = {};
      for (const p of payments) byMethod[p.method] = (byMethod[p.method] ?? 0) + Number(p.amount);

      const totalRooms = rooms.count ?? 0;
      const days = daysInRange(from, to);
      const occupancyRate = totalRooms ? Math.min(100, Math.round((roomNights / (totalRooms * days)) * 100)) : 0;

      return {
        reservations: reservations.length,
        roomNights,
        revenue,
        adr: roomNights ? Math.round(revenue / roomNights) : 0,
        occupancyRate,
        byStatus,
        byMethod,
      };
    },
  });
}

export interface ReservationRow {
  reference: string; status: string; check_in_date: string; check_out_date: string;
  adults: number; children: number; total_amount: number; guest: { full_name: string } | null;
}

export function useReservationRows(propertyId: string, from: string, to: string) {
  return useQuery({
    queryKey: ["report-res-rows", propertyId, from, to],
    enabled: !!propertyId && !!from && !!to,
    queryFn: async (): Promise<ReservationRow[]> => {
      const { data, error } = await supabase
        .from("reservations")
        .select("reference, status, check_in_date, check_out_date, adults, children, total_amount, guest:guests(full_name)")
        .eq("property_id", propertyId)
        .gte("check_in_date", from).lte("check_in_date", to)
        .order("check_in_date", { ascending: true })
        .limit(5000);
      if (error) throw error;
      return (data ?? []) as unknown as ReservationRow[];
    },
  });
}

// Build a CSV string and trigger a browser download — no server round-trip.
export function downloadCsv(filename: string, rows: Record<string, string | number>[]) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => escape(r[h])).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
