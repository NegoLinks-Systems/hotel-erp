import { useState } from "react";
import {
  useHousekeepingTasks, useCreateHousekeepingTask, useAdvanceHousekeepingTask,
  HK_STATUSES, HK_PRIORITIES,
} from "@/hooks/useHousekeeping";
import { useRooms } from "@/hooks/useRooms";
import { useAuth } from "@/contexts/AuthContext";

const statusBadge: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  in_progress: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  completed: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  inspected: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  failed: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

const priorityBadge: Record<string, string> = {
  low: "text-slate-400",
  medium: "text-slate-500",
  high: "text-amber-600",
  urgent: "text-rose-600 font-semibold",
};

// What the "advance" button does next, given the current status.
const nextStep: Record<string, { label: string; status: string } | null> = {
  pending: { label: "Start", status: "in_progress" },
  in_progress: { label: "Mark done", status: "completed" },
  completed: { label: "Pass inspection", status: "inspected" },
  inspected: null,
  failed: { label: "Re-open", status: "pending" },
};

export function HousekeepingPage({ propertyId }: { propertyId: string | null }) {
  const { can, organizationId } = useAuth();
  const [filter, setFilter] = useState<string | undefined>("pending");
  const [showAdd, setShowAdd] = useState(false);

  const { data: tasks, isLoading } = useHousekeepingTasks(propertyId ?? "", filter);
  const advance = useAdvanceHousekeepingTask(propertyId ?? "");
  const writable = can("housekeeping:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Housekeeping</h1>
        {writable && (
          <button
            onClick={() => setShowAdd(true)}
            className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90"
          >
            New task
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
        {HK_STATUSES.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s.replace(/_/g, " ")} />
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Room</th>
              <th className="px-4 py-3 font-medium">Task</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Scheduled</th>
              <th className="px-4 py-3 font-medium">Status</th>
              {writable && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
            )}
            {!isLoading && (tasks ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No tasks in this view.</td></tr>
            )}
            {(tasks ?? []).map((t) => {
              const step = nextStep[t.status];
              return (
                <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="px-4 py-3 font-medium">{t.room?.room_number ?? "—"}</td>
                  <td className="px-4 py-3 capitalize text-slate-600 dark:text-slate-300">{t.task_type}</td>
                  <td className={`px-4 py-3 capitalize ${priorityBadge[t.priority] ?? ""}`}>{t.priority}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {t.scheduled_for ? new Date(t.scheduled_for).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${statusBadge[t.status] ?? statusBadge.pending}`}>
                      {t.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  {writable && (
                    <td className="px-4 py-3 text-right">
                      {step && (
                        <button
                          onClick={() => advance.mutate({ id: t.id, status: step.status, roomId: t.room?.id })}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {step.label}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <AddTaskModal
          propertyId={propertyId}
          organizationId={organizationId ?? ""}
          onClose={() => setShowAdd(false)}
        />
      )}
    </div>
  );
}

function AddTaskModal({
  propertyId, organizationId, onClose,
}: { propertyId: string; organizationId: string; onClose: () => void }) {
  const create = useCreateHousekeepingTask(propertyId);
  const { data: rooms } = useRooms(propertyId);
  const [roomId, setRoomId] = useState("");
  const [taskType, setTaskType] = useState("cleaning");
  const [priority, setPriority] = useState("medium");
  const [scheduled, setScheduled] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!roomId) return setErr("Select a room.");
    try {
      await create.mutateAsync({
        organization_id: organizationId,
        room_id: roomId,
        task_type: taskType,
        priority,
        scheduled_for: scheduled ? new Date(scheduled).toISOString() : undefined,
        notes: notes.trim() || undefined,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create task.");
    }
  }

  const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">New housekeeping task</h2>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Room</span>
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={input}>
            <option value="">Select room…</option>
            {(rooms ?? []).map((r) => (
              <option key={r.id} value={r.id}>{r.room_number}{r.room_type ? ` · ${r.room_type.name}` : ""}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500">Task type</span>
            <select value={taskType} onChange={(e) => setTaskType(e.target.value)} className={input}>
              <option value="cleaning">Cleaning</option>
              <option value="inspection">Inspection</option>
              <option value="turndown">Turndown</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500">Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className={`${input} capitalize`}>
              {HK_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Scheduled for (optional)</span>
          <input type="datetime-local" value={scheduled} onChange={(e) => setScheduled(e.target.value)} className={input} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Notes (optional)</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={input} />
        </label>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={submit} disabled={create.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
            {create.isPending ? "Saving…" : "Create task"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Chip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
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
