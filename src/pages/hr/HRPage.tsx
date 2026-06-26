import { type ReactNode, useMemo, useState } from "react";
import {
  useEmployees, useCreateEmployee,
  useAttendanceForDate, useUpsertAttendance,
  useLeaveRequests, useCreateLeaveRequest, useSetLeaveStatus,
  ATTENDANCE_STATUSES, LEAVE_STATUSES, EMPLOYMENT_TYPES,
  type AttendanceRow,
} from "@/hooks/useHr";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Users, CalendarClock, Plane, Check, X, LogIn, LogOut } from "lucide-react";

type Tab = "staff" | "attendance" | "leave";

const label = (s: string) => s.replace(/_/g, " ");

export function HRPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("staff");
  const writable = can("hr:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Human Resources</h1>
      <div className="flex flex-wrap gap-2">
        <TabBtn active={tab === "staff"} onClick={() => setTab("staff")} icon={<Users size={16} />} label="Staff" />
        <TabBtn active={tab === "attendance"} onClick={() => setTab("attendance")} icon={<CalendarClock size={16} />} label="Attendance" />
        <TabBtn active={tab === "leave"} onClick={() => setTab("leave")} icon={<Plane size={16} />} label="Leave" />
      </div>
      {tab === "staff" && <StaffTab propertyId={propertyId} writable={writable} />}
      {tab === "attendance" && <AttendanceTab propertyId={propertyId} writable={writable} />}
      {tab === "leave" && <LeaveTab propertyId={propertyId} writable={writable} />}
    </div>
  );
}

// ---- Staff ------------------------------------------------------------------
function StaffTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const { data: employees, isLoading } = useEmployees(propertyId);
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div className="space-y-3">
      {writable && (
        <div className="flex justify-end">
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> Add employee
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Department</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Hired</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (employees ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No employees yet.</td></tr>
            )}
            {(employees ?? []).map((e) => (
              <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3">
                  <div className="font-medium">{e.full_name}</div>
                  {e.phone && <div className="text-xs text-slate-400">{e.phone}</div>}
                </td>
                <td className="px-4 py-3 text-slate-500">{e.job_title ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{e.department ?? "—"}</td>
                <td className="px-4 py-3 capitalize text-slate-500">{e.employment_type ? label(e.employment_type) : "—"}</td>
                <td className="px-4 py-3 text-slate-500">{e.hire_date ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${e.is_active ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                    {e.is_active ? "active" : "inactive"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showAdd && <AddEmployeeModal propertyId={propertyId} onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function AddEmployeeModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId } = useAuth();
  const create = useCreateEmployee(propertyId);
  const [f, setF] = useState({ full_name: "", job_title: "", department: "", employment_type: "full_time", phone: "", email: "", hire_date: "", salary: "" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    setErr(null);
    if (!f.full_name.trim()) return setErr("Name is required.");
    try {
      await create.mutateAsync({
        organization_id: organizationId ?? "",
        full_name: f.full_name.trim(),
        job_title: f.job_title.trim() || undefined,
        department: f.department.trim() || undefined,
        employment_type: f.employment_type,
        phone: f.phone.trim() || undefined,
        email: f.email.trim() || undefined,
        hire_date: f.hire_date || undefined,
        salary: f.salary ? Number(f.salary) : undefined,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not add employee."); }
  }

  return (
    <Modal title="Add employee" onClose={onClose}>
      <Field label="Full name"><input className={inputCls} value={f.full_name} onChange={(e) => set("full_name", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Job title"><input className={inputCls} value={f.job_title} onChange={(e) => set("job_title", e.target.value)} placeholder="e.g. Receptionist" /></Field>
        <Field label="Department"><input className={inputCls} value={f.department} onChange={(e) => set("department", e.target.value)} placeholder="Front office" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Employment type">
          <select className={`${inputCls} capitalize`} value={f.employment_type} onChange={(e) => set("employment_type", e.target.value)}>
            {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
          </select>
        </Field>
        <Field label="Hire date"><input type="date" className={inputCls} value={f.hire_date} onChange={(e) => set("hire_date", e.target.value)} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Phone"><input className={inputCls} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="Monthly salary (₦)"><input className={inputCls} inputMode="decimal" value={f.salary} onChange={(e) => set("salary", e.target.value)} /></Field>
      </div>
      <Field label="Email"><input className={inputCls} value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Add employee" />
    </Modal>
  );
}

// ---- Attendance -------------------------------------------------------------
const attendanceBadge: Record<string, string> = {
  present: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  late: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  absent: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  leave: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

function AttendanceTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const { organizationId } = useAuth();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const { data: employees, isLoading } = useEmployees(propertyId);
  const { data: rows } = useAttendanceForDate(organizationId ?? "", date);
  const upsert = useUpsertAttendance(organizationId ?? "");

  const byEmp = useMemo(() => {
    const m: Record<string, AttendanceRow> = {};
    for (const r of rows ?? []) m[r.employee_id] = r;
    return m;
  }, [rows]);

  const active = (employees ?? []).filter((e) => e.is_active);
  const fmtTime = (t: string | null) => (t ? new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <label className="text-sm text-slate-500">Date</label>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-slate-300 bg-transparent px-3 py-1.5 text-sm dark:border-slate-700" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Employee</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">In</th>
              <th className="px-4 py-3 font-medium">Out</th>
              {writable && <th className="px-4 py-3 text-right font-medium">Clock</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && active.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No active employees.</td></tr>
            )}
            {active.map((e) => {
              const row = byEmp[e.id];
              const status = row?.status ?? "—";
              return (
                <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="px-4 py-3 font-medium">{e.full_name}</td>
                  <td className="px-4 py-3">
                    {writable ? (
                      <select
                        value={row?.status ?? ""}
                        onChange={(ev) => upsert.mutate({ employee_id: e.id, date, status: ev.target.value })}
                        className="rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs capitalize dark:border-slate-700"
                      >
                        <option value="" disabled>Set…</option>
                        {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    ) : (
                      <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${attendanceBadge[status] ?? "text-slate-400"}`}>{status}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-500">{fmtTime(row?.check_in ?? null)}</td>
                  <td className="px-4 py-3 tabular-nums text-slate-500">{fmtTime(row?.check_out ?? null)}</td>
                  {writable && (
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => upsert.mutate({ employee_id: e.id, date, check_in: new Date().toISOString(), status: row?.status ?? "present" })}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <LogIn size={12} /> In
                        </button>
                        <button
                          onClick={() => upsert.mutate({ employee_id: e.id, date, check_out: new Date().toISOString() })}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          <LogOut size={12} /> Out
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- Leave ------------------------------------------------------------------
const leaveBadge: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  rejected: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

function LeaveTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const { organizationId, user } = useAuth();
  const [filter, setFilter] = useState<string | undefined>();
  const [showNew, setShowNew] = useState(false);
  const { data: requests, isLoading } = useLeaveRequests(organizationId ?? "", filter);
  const setStatus = useSetLeaveStatus(organizationId ?? "");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
          {LEAVE_STATUSES.map((s) => <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s} />)}
        </div>
        {writable && (
          <button onClick={() => setShowNew(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> New request
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Employee</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Dates</th>
              <th className="px-4 py-3 font-medium">Status</th>
              {writable && <th className="px-4 py-3 text-right font-medium">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (requests ?? []).length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No leave requests.</td></tr>
            )}
            {(requests ?? []).map((r) => (
              <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3 font-medium">{r.employee?.full_name ?? "—"}</td>
                <td className="px-4 py-3 capitalize text-slate-500">{label(r.leave_type)}</td>
                <td className="px-4 py-3 text-slate-500">{r.start_date} → {r.end_date}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${leaveBadge[r.status] ?? leaveBadge.pending}`}>{r.status}</span>
                </td>
                {writable && (
                  <td className="px-4 py-3">
                    {r.status === "pending" ? (
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => setStatus.mutate({ id: r.id, status: "approved", approvedBy: user?.id })} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:opacity-90">
                          <Check size={12} /> Approve
                        </button>
                        <button onClick={() => setStatus.mutate({ id: r.id, status: "rejected", approvedBy: user?.id })} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                          <X size={12} /> Reject
                        </button>
                      </div>
                    ) : <span className="block text-right text-xs text-slate-400">—</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showNew && <NewLeaveModal propertyId={propertyId} onClose={() => setShowNew(false)} />}
    </div>
  );
}

function NewLeaveModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId } = useAuth();
  const { data: employees } = useEmployees(propertyId);
  const create = useCreateLeaveRequest(organizationId ?? "");
  const [employeeId, setEmployeeId] = useState("");
  const [leaveType, setLeaveType] = useState("annual");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!employeeId) return setErr("Select an employee.");
    if (!startDate || !endDate) return setErr("Select start and end dates.");
    if (endDate < startDate) return setErr("End date can't be before start date.");
    try {
      await create.mutateAsync({
        employee_id: employeeId,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not create request."); }
  }

  return (
    <Modal title="New leave request" onClose={onClose}>
      <Field label="Employee">
        <select className={inputCls} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">Select…</option>
          {(employees ?? []).filter((e) => e.is_active).map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
        </select>
      </Field>
      <Field label="Leave type">
        <select className={`${inputCls} capitalize`} value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
          {["annual", "sick", "unpaid", "maternity", "compassionate"].map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start"><input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></Field>
        <Field label="End"><input type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
      </div>
      <Field label="Reason (optional)"><textarea className={inputCls} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Submit request" />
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
