import { type ReactNode, useState } from "react";
import { useReportSummary, useReservationRows, downloadCsv } from "@/hooks/useReports";
import { useAuth } from "@/contexts/AuthContext";
import { BarChart3, Download, TrendingUp, BedDouble, Receipt, Percent } from "lucide-react";

const money = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });
const label = (s: string) => s.replace(/_/g, " ");

function monthStart() { return new Date().toISOString().slice(0, 8) + "01"; }
function today() { return new Date().toISOString().slice(0, 10); }

export function ReportsPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());

  const canView = can("reports:read");
  const { data: summary, isLoading } = useReportSummary(propertyId ?? "", from, to);
  const { data: rows } = useReservationRows(propertyId ?? "", from, to);

  if (!propertyId) return <div className="text-slate-500">No property linked to your account.</div>;
  if (!canView) return <div className="text-slate-500">You don't have access to reports.</div>;

  function exportReservations() {
    const flat = (rows ?? []).map((r) => ({
      reference: r.reference,
      guest: r.guest?.full_name ?? "",
      status: r.status,
      check_in: r.check_in_date,
      check_out: r.check_out_date,
      adults: r.adults,
      children: r.children,
      total: r.total_amount,
    }));
    downloadCsv(`reservations_${from}_to_${to}.csv`, flat);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight"><BarChart3 size={20} className="text-brand" /> Reports</h1>
        <button onClick={exportReservations} disabled={(rows ?? []).length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800">
          <Download size={15} /> Export reservations (CSV)
        </button>
      </div>

      {/* Range picker */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
        <label className="space-y-1"><span className="block text-xs font-medium text-slate-500">From</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" />
        </label>
        <label className="space-y-1"><span className="block text-xs font-medium text-slate-500">To</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" />
        </label>
        <span className="pb-2 text-xs text-slate-400">Occupancy & arrivals are counted by check-in date; revenue by payment date.</span>
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-slate-400">Crunching the numbers…</div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi icon={<Receipt size={16} />} label="Reservations" value={String(summary?.reservations ?? 0)} />
            <Kpi icon={<BedDouble size={16} />} label="Room nights" value={String(summary?.roomNights ?? 0)} />
            <Kpi icon={<TrendingUp size={16} />} label="Revenue" value={money(summary?.revenue ?? 0)} />
            <Kpi icon={<TrendingUp size={16} />} label="ADR" value={money(summary?.adr ?? 0)} />
            <Kpi icon={<Percent size={16} />} label="Occupancy" value={`${summary?.occupancyRate ?? 0}%`} />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Breakdown title="Reservations by status" rows={Object.entries(summary?.byStatus ?? {}).map(([k, v]) => ({ label: label(k), value: String(v) }))} />
            <Breakdown title="Revenue by payment method" rows={Object.entries(summary?.byMethod ?? {}).map(([k, v]) => ({ label: label(k), value: money(v) }))} />
          </div>
        </>
      )}
    </div>
  );
}

function Kpi({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex items-center gap-1.5 text-xs text-slate-500">{icon}{label}</div>
      <div className="mt-1.5 text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { label: string; value: string }[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
      <h2 className="mb-3 font-medium">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">No data in this range.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between text-sm">
              <span className="capitalize text-slate-600 dark:text-slate-300">{r.label}</span>
              <span className="tabular-nums font-medium">{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
