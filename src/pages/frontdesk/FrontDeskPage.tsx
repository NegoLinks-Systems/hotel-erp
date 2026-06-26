import { type ReactNode, useState } from "react";
import {
  useArrivals, useInHouse, useAvailableRooms, useCheckIn, useCheckOut,
  type Arrival, type InHouseStay,
} from "@/hooks/useFrontDesk";
import { useAuth } from "@/contexts/AuthContext";
import { LogIn, LogOut, BedDouble } from "lucide-react";

type Tab = "arrivals" | "inhouse" | "departures";

export function FrontDeskPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("arrivals");
  const [checkInFor, setCheckInFor] = useState<Arrival | null>(null);

  const { data: arrivals, isLoading: loadingArrivals } = useArrivals(propertyId ?? "");
  const { data: inHouse, isLoading: loadingInHouse } = useInHouse(propertyId ?? "");
  const checkOut = useCheckOut(propertyId ?? "");
  const { organizationId, user } = useAuth();

  const canCheckIn = can("checkin:write") || can("reservations:write");
  const canCheckOut = can("checkout:write") || can("reservations:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const departures = (inHouse ?? []).filter(
    (s) => s.reservation?.check_out_date === todayStr
  );

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "arrivals", label: "Arrivals", count: (arrivals ?? []).length },
    { key: "inhouse", label: "In-house", count: (inHouse ?? []).length },
    { key: "departures", label: "Departures today", count: departures.length },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Front Desk</h1>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${
              tab === t.key
                ? "bg-brand text-brand-fg"
                : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
            <span className={`rounded-full px-1.5 text-xs ${tab === t.key ? "bg-white/25" : "bg-slate-200 dark:bg-slate-700"}`}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Arrivals */}
      {tab === "arrivals" && (
        <Panel
          loading={loadingArrivals}
          empty={(arrivals ?? []).length === 0}
          emptyText="No arrivals due. Confirmed reservations with today's (or an earlier) check-in date appear here."
          head={["Reference", "Guest", "Stay", "Guests", ""]}
        >
          {(arrivals ?? []).map((a) => (
            <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
              <td className="px-4 py-3 font-mono text-xs">{a.reference}</td>
              <td className="px-4 py-3 font-medium">{a.guest?.full_name ?? "—"}</td>
              <td className="px-4 py-3 text-slate-500">{a.check_in_date} → {a.check_out_date}</td>
              <td className="px-4 py-3 text-slate-500">{a.adults}A{a.children ? ` · ${a.children}C` : ""}</td>
              <td className="px-4 py-3 text-right">
                {canCheckIn && (
                  <button
                    onClick={() => setCheckInFor(a)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-brand-fg hover:opacity-90"
                  >
                    <LogIn size={14} /> Check in
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Panel>
      )}

      {/* In-house & Departures share a table shape */}
      {(tab === "inhouse" || tab === "departures") && (
        <Panel
          loading={loadingInHouse}
          empty={(tab === "inhouse" ? inHouse ?? [] : departures).length === 0}
          emptyText={tab === "inhouse" ? "No guests are currently checked in." : "No departures scheduled for today."}
          head={["Room", "Guest", "Reference", "Checked in", ""]}
        >
          {(tab === "inhouse" ? inHouse ?? [] : departures).map((s: InHouseStay) => (
            <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
              <td className="px-4 py-3">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <BedDouble size={14} className="text-slate-400" />
                  {s.room?.room_number ?? "—"}
                </span>
              </td>
              <td className="px-4 py-3 font-medium">{s.guest?.full_name ?? "—"}</td>
              <td className="px-4 py-3 font-mono text-xs text-slate-500">{s.reservation?.reference ?? "—"}</td>
              <td className="px-4 py-3 text-slate-500">{new Date(s.checked_in_at).toLocaleString()}</td>
              <td className="px-4 py-3 text-right">
                {canCheckOut && (
                  <button
                    onClick={() =>
                      checkOut.mutate({
                        organization_id: organizationId ?? "",
                        stay_id: s.id,
                        room_id: s.room?.id ?? "",
                        reservation_id: s.reservation?.id ?? null,
                        checked_out_by: user?.id,
                      })
                    }
                    disabled={checkOut.isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <LogOut size={14} /> Check out
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Panel>
      )}

      {checkInFor && (
        <CheckInModal
          propertyId={propertyId}
          organizationId={organizationId ?? ""}
          userId={user?.id}
          arrival={checkInFor}
          onClose={() => setCheckInFor(null)}
        />
      )}
    </div>
  );
}

// ---- Check-in modal: assign a room, then commit -----------------------------
function CheckInModal({
  propertyId, organizationId, userId, arrival, onClose,
}: {
  propertyId: string; organizationId: string; userId?: string;
  arrival: Arrival; onClose: () => void;
}) {
  const { data: rooms, isLoading } = useAvailableRooms(propertyId);
  const checkIn = useCheckIn(propertyId);
  const preAllocated = arrival.reservation_rooms?.find((r) => r.room_id)?.room_id ?? "";
  const [roomId, setRoomId] = useState(preAllocated);
  const [keyCard, setKeyCard] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!roomId) return setErr("Select a room to assign.");
    if (!arrival.guest?.id) return setErr("This reservation has no guest on file.");
    try {
      await checkIn.mutateAsync({
        organization_id: organizationId,
        reservation_id: arrival.id,
        guest_id: arrival.guest.id,
        room_id: roomId,
        checked_in_by: userId,
        key_card_no: keyCard.trim() || undefined,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Check-in failed.");
    }
  }

  const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  // If a room was pre-allocated on the reservation, surface it even though it's
  // no longer in the "available" pool, so the operator can keep that assignment.
  const options = rooms ?? [];
  const hasPre = preAllocated && !options.some((r) => r.id === preAllocated);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <div>
          <h2 className="text-lg font-semibold">Check in</h2>
          <p className="text-sm text-slate-500">
            {arrival.guest?.full_name} · {arrival.reference}
          </p>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Assign room</span>
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={input}>
            <option value="">{isLoading ? "Loading rooms…" : "Select an available room…"}</option>
            {hasPre && <option value={preAllocated}>Pre-allocated room</option>}
            {options.map((r) => (
              <option key={r.id} value={r.id}>
                {r.room_number}{r.room_type ? ` · ${r.room_type.name}` : ""}
              </option>
            ))}
          </select>
          {!isLoading && options.length === 0 && !hasPre && (
            <span className="text-xs text-amber-600">No rooms are currently available.</span>
          )}
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Key card no. (optional)</span>
          <input value={keyCard} onChange={(e) => setKeyCard(e.target.value)} className={input} placeholder="e.g. KC-204" />
        </label>

        {err && <p className="text-sm text-rose-600">{err}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={submit} disabled={checkIn.isPending} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
            <LogIn size={15} /> {checkIn.isPending ? "Checking in…" : "Confirm check-in"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- Shared table panel -----------------------------------------------------
function Panel({
  loading, empty, emptyText, head, children,
}: {
  loading: boolean; empty: boolean; emptyText: string;
  head: string[]; children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
          <tr>
            {head.map((h, i) => (
              <th key={i} className={`px-4 py-3 font-medium ${i === head.length - 1 ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {loading && (
            <tr><td colSpan={head.length} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
          )}
          {!loading && empty && (
            <tr><td colSpan={head.length} className="px-4 py-8 text-center text-slate-400">{emptyText}</td></tr>
          )}
          {!loading && !empty && children}
        </tbody>
      </table>
    </div>
  );
}
