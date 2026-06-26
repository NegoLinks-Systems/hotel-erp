import { useState } from "react";
import { useReservations, useUpdateReservationStatus } from "@/hooks/useReservations";
import { useAuth } from "@/contexts/AuthContext";

const STATUSES = ["confirmed", "checked_in", "checked_out", "cancelled"] as const;

const badge: Record<string, string> = {
  confirmed: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  checked_in: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  checked_out: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  cancelled: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
};

export function ReservationsPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [filter, setFilter] = useState<string | undefined>();
  const { data, isLoading } = useReservations(propertyId ?? "", filter);
  const updateStatus = useUpdateReservationStatus(propertyId ?? "");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Reservations</h1>
      </div>

      <div className="flex flex-wrap gap-2">
        <FilterChip active={!filter} onClick={() => setFilter(undefined)} label="All" />
        {STATUSES.map((s) => (
          <FilterChip key={s} active={filter === s} onClick={() => setFilter(s)} label={s.replace("_", " ")} />
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Guest</th>
              <th className="px-4 py-3 font-medium">Dates</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Balance</th>
              {can("reservations:write") && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
            )}
            {!isLoading && (data ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No reservations match this view.</td></tr>
            )}
            {(data ?? []).map((r) => (
              <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3 font-mono text-xs">{r.reference}</td>
                <td className="px-4 py-3">{r.guest?.full_name ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{r.check_in_date} → {r.check_out_date}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${badge[r.status] ?? badge.pending}`}>
                    {r.status.replace("_", " ")}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  ₦{(r.total_amount - r.paid_amount).toLocaleString()}
                </td>
                {can("reservations:write") && (
                  <td className="px-4 py-3 text-right">
                    {r.status === "confirmed" && (
                      <button
                        onClick={() => updateStatus.mutate({ id: r.id, status: "checked_in" })}
                        className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-brand-fg hover:opacity-90"
                      >
                        Check in
                      </button>
                    )}
                    {r.status === "checked_in" && (
                      <button
                        onClick={() => updateStatus.mutate({ id: r.id, status: "checked_out" })}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Check out
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm capitalize ${
        active
          ? "bg-brand text-brand-fg"
          : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      }`}
    >
      {label}
    </button>
  );
}
