import { type ReactNode, useState } from "react";
import {
  useIncidents, useCreateIncident, useUpdateIncidentStatus,
  useVisitorLogs, useSignInVisitor, useSignOutVisitor,
  INCIDENT_STATUSES, SEVERITIES,
} from "@/hooks/useSecurity";
import { useGuests } from "@/hooks/useGuests";
import { useRooms } from "@/hooks/useRooms";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, ShieldAlert, UserCheck, LogOut, MapPin } from "lucide-react";

type Tab = "incidents" | "visitors";

const severityBadge: Record<string, string> = {
  low: "text-slate-400", medium: "text-slate-500", high: "text-amber-600", urgent: "text-rose-600 font-semibold",
};
const incidentStatusBadge: Record<string, string> = {
  open: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  investigating: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  resolved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  closed: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function SecurityPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("incidents");
  const writable = can("security:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Security</h1>
      <div className="flex flex-wrap gap-2">
        <TabBtn active={tab === "incidents"} onClick={() => setTab("incidents")} icon={<ShieldAlert size={16} />} label="Incidents" />
        <TabBtn active={tab === "visitors"} onClick={() => setTab("visitors")} icon={<UserCheck size={16} />} label="Visitors" />
      </div>
      {tab === "incidents" ? <IncidentsTab propertyId={propertyId} writable={writable} /> : <VisitorsTab propertyId={propertyId} writable={writable} />}
    </div>
  );
}

// ---- Incidents --------------------------------------------------------------
function IncidentsTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const [filter, setFilter] = useState<string | undefined>();
  const [showCreate, setShowCreate] = useState(false);
  const { data: incidents, isLoading } = useIncidents(propertyId, filter);
  const updateStatus = useUpdateIncidentStatus(propertyId);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
          {INCIDENT_STATUSES.map((s) => <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s} />)}
        </div>
        {writable && (
          <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> Log incident
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Incident</th>
              <th className="px-4 py-3 font-medium">Severity</th>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (incidents ?? []).length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">{filter ? "No incidents with this status." : "No incidents logged."}</td></tr>
            )}
            {(incidents ?? []).map((it) => {
              const done = it.status === "resolved" || it.status === "closed";
              return (
                <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="px-4 py-3">
                    <div className="font-medium">{it.title}</div>
                    {it.location && <div className="inline-flex items-center gap-1 text-xs text-slate-400"><MapPin size={11} />{it.location}</div>}
                  </td>
                  <td className={`px-4 py-3 capitalize ${severityBadge[it.severity] ?? ""}`}>{it.severity}</td>
                  <td className="px-4 py-3 text-slate-500">{new Date(it.occurred_at).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    {writable && !done ? (
                      <select
                        value={it.status}
                        onChange={(e) => updateStatus.mutate({ id: it.id, status: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs capitalize dark:border-slate-700"
                      >
                        {INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    ) : (
                      <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${incidentStatusBadge[it.status] ?? incidentStatusBadge.open}`}>{it.status}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showCreate && <CreateIncidentModal propertyId={propertyId} onClose={() => setShowCreate(false)} />}
    </div>
  );
}

function CreateIncidentModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId, user } = useAuth();
  const create = useCreateIncident(propertyId);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [location, setLocation] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!title.trim()) return setErr("Title is required.");
    try {
      await create.mutateAsync({
        organization_id: organizationId ?? "",
        title: title.trim(),
        description: description.trim() || undefined,
        severity,
        location: location.trim() || undefined,
        occurred_at: occurredAt ? new Date(occurredAt).toISOString() : undefined,
        reported_by: user?.id,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not log incident."); }
  }

  return (
    <Modal title="Log incident" onClose={onClose}>
      <Field label="Title"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Noise complaint, 3rd floor" /></Field>
      <Field label="Description (optional)"><textarea className={inputCls} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Severity">
          <select className={`${inputCls} capitalize`} value={severity} onChange={(e) => setSeverity(e.target.value)}>
            {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="When (optional)"><input type="datetime-local" className={inputCls} value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} /></Field>
      </div>
      <Field label="Location (optional)"><input className={inputCls} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Lobby / Room 204 / Car park" /></Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Log incident" />
    </Modal>
  );
}

// ---- Visitors ---------------------------------------------------------------
function VisitorsTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const [onsiteOnly, setOnsiteOnly] = useState(true);
  const [showSignIn, setShowSignIn] = useState(false);
  const { data: visitors, isLoading } = useVisitorLogs(propertyId, onsiteOnly);
  const signOut = useSignOutVisitor(propertyId);
  const fmt = (t: string) => new Date(t).toLocaleString([], { dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Chip active={onsiteOnly} onClick={() => setOnsiteOnly(true)} label="On site now" />
          <Chip active={!onsiteOnly} onClick={() => setOnsiteOnly(false)} label="All recent" />
        </div>
        {writable && (
          <button onClick={() => setShowSignIn(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> Sign in visitor
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Visitor</th>
              <th className="px-4 py-3 font-medium">Visiting</th>
              <th className="px-4 py-3 font-medium">Purpose</th>
              <th className="px-4 py-3 font-medium">Signed in</th>
              <th className="px-4 py-3 font-medium">Out</th>
              {writable && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (visitors ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">{onsiteOnly ? "No visitors on site." : "No visitor records."}</td></tr>
            )}
            {(visitors ?? []).map((v) => (
              <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3">
                  <div className="font-medium">{v.visitor_name}</div>
                  {v.id_number && <div className="text-xs text-slate-400">ID: {v.id_number}</div>}
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {v.visiting_guest?.full_name ?? "—"}{v.room ? ` · Rm ${v.room.room_number}` : ""}
                </td>
                <td className="px-4 py-3 text-slate-500">{v.purpose ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{fmt(v.checked_in_at)}</td>
                <td className="px-4 py-3 text-slate-500">{v.checked_out_at ? fmt(v.checked_out_at) : <span className="text-emerald-600">on site</span>}</td>
                {writable && (
                  <td className="px-4 py-3 text-right">
                    {!v.checked_out_at && (
                      <button onClick={() => signOut.mutate(v.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                        <LogOut size={12} /> Sign out
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showSignIn && <SignInVisitorModal propertyId={propertyId} onClose={() => setShowSignIn(false)} />}
    </div>
  );
}

function SignInVisitorModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId, user } = useAuth();
  const { data: guests } = useGuests(organizationId ?? "");
  const { data: rooms } = useRooms(propertyId);
  const signIn = useSignInVisitor(propertyId);

  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [guestId, setGuestId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!name.trim()) return setErr("Visitor name is required.");
    try {
      await signIn.mutateAsync({
        organization_id: organizationId ?? "",
        visitor_name: name.trim(),
        purpose: purpose.trim() || undefined,
        id_number: idNumber.trim() || undefined,
        visiting_guest_id: guestId || undefined,
        room_id: roomId || undefined,
        logged_by: user?.id,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not sign in visitor."); }
  }

  return (
    <Modal title="Sign in visitor" onClose={onClose}>
      <Field label="Visitor name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="ID number (optional)"><input className={inputCls} value={idNumber} onChange={(e) => setIdNumber(e.target.value)} /></Field>
        <Field label="Purpose (optional)"><input className={inputCls} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Delivery, meeting" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Visiting guest (optional)">
          <select className={inputCls} value={guestId} onChange={(e) => setGuestId(e.target.value)}>
            <option value="">None</option>
            {(guests ?? []).map((g) => <option key={g.id} value={g.id}>{g.full_name}</option>)}
          </select>
        </Field>
        <Field label="Room (optional)">
          <select className={inputCls} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">None</option>
            {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.room_number}</option>)}
          </select>
        </Field>
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={signIn.isPending} label="Sign in" />
    </Modal>
  );
}

// ---- Shared primitives ------------------------------------------------------
const inputCls = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${active ? "bg-brand text-brand-fg" : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
      {icon}{label}
    </button>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="my-8 w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1"><span className="text-xs font-medium text-slate-500">{label}</span>{children}</label>;
}

function Actions({ onClose, onSubmit, loading, label }: { onClose: () => void; onSubmit: () => void; loading: boolean; label: string }) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
      <button onClick={onSubmit} disabled={loading} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">{loading ? "Saving…" : label}</button>
    </div>
  );
}

function Chip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className={`rounded-full px-3 py-1.5 text-sm capitalize ${active ? "bg-brand text-brand-fg" : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
      {label}
    </button>
  );
}
