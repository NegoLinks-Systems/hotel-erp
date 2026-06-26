import { type ReactNode, useState } from "react";
import {
  useWorkOrders, useCreateWorkOrder, useUpdateWorkOrderStatus, useCompleteWorkOrder,
  useAssets, useCreateAsset,
  WORK_ORDER_STATUSES, WO_PRIORITIES,
  type WorkOrder,
} from "@/hooks/useMaintenance";
import { useRooms } from "@/hooks/useRooms";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Wrench, Boxes, BedDouble } from "lucide-react";

const money = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

type Tab = "orders" | "assets";

const statusBadge: Record<string, string> = {
  open: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  assigned: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  in_progress: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  on_hold: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  cancelled: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

const priorityBadge: Record<string, string> = {
  low: "text-slate-400", medium: "text-slate-500", high: "text-amber-600", urgent: "text-rose-600 font-semibold",
};

export function MaintenancePage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("orders");
  const writable = can("maintenance:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Maintenance</h1>
      <div className="flex flex-wrap gap-2">
        <TabBtn active={tab === "orders"} onClick={() => setTab("orders")} icon={<Wrench size={16} />} label="Work Orders" />
        <TabBtn active={tab === "assets"} onClick={() => setTab("assets")} icon={<Boxes size={16} />} label="Assets" />
      </div>
      {tab === "orders" ? <WorkOrdersTab propertyId={propertyId} writable={writable} /> : <AssetsTab propertyId={propertyId} writable={writable} />}
    </div>
  );
}

// ---- Work orders ------------------------------------------------------------
function WorkOrdersTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const [filter, setFilter] = useState<string | undefined>();
  const [showCreate, setShowCreate] = useState(false);
  const [completing, setCompleting] = useState<WorkOrder | null>(null);
  const { data: orders, isLoading } = useWorkOrders(propertyId, filter);
  const updateStatus = useUpdateWorkOrderStatus(propertyId);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
          {WORK_ORDER_STATUSES.map((s) => <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s.replace(/_/g, " ")} />)}
        </div>
        {writable && (
          <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> New work order
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Work order</th>
              <th className="px-4 py-3 font-medium">Target</th>
              <th className="px-4 py-3 font-medium">Priority</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Cost</th>
              {writable && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (orders ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">{filter ? "No work orders with this status." : "No work orders yet."}</td></tr>
            )}
            {(orders ?? []).map((w) => {
              const done = w.status === "completed" || w.status === "cancelled";
              return (
                <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="px-4 py-3">
                    <div className="font-medium">{w.title}</div>
                    {w.scheduled_for && <div className="text-xs text-slate-400">Scheduled {new Date(w.scheduled_for).toLocaleDateString()}</div>}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {w.room ? <span className="inline-flex items-center gap-1"><BedDouble size={13} className="text-slate-400" />Room {w.room.room_number}</span>
                      : w.asset ? w.asset.name : "—"}
                  </td>
                  <td className={`px-4 py-3 capitalize ${priorityBadge[w.priority] ?? ""}`}>{w.priority}</td>
                  <td className="px-4 py-3">
                    {writable && !done ? (
                      <select
                        value={w.status}
                        onChange={(e) => updateStatus.mutate({ id: w.id, status: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs capitalize dark:border-slate-700"
                      >
                        {WORK_ORDER_STATUSES.filter((s) => s !== "completed").map((s) => (
                          <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                        ))}
                      </select>
                    ) : (
                      <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${statusBadge[w.status] ?? statusBadge.open}`}>{w.status.replace(/_/g, " ")}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{w.cost != null ? money(w.cost) : "—"}</td>
                  {writable && (
                    <td className="px-4 py-3 text-right">
                      {!done && (
                        <button onClick={() => setCompleting(w)} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-brand-fg hover:opacity-90">
                          Complete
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

      {showCreate && <CreateWorkOrderModal propertyId={propertyId} onClose={() => setShowCreate(false)} />}
      {completing && <CompleteWorkOrderModal propertyId={propertyId} workOrder={completing} onClose={() => setCompleting(null)} />}
    </div>
  );
}

function CreateWorkOrderModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId, user } = useAuth();
  const { data: rooms } = useRooms(propertyId);
  const { data: assets } = useAssets(propertyId);
  const create = useCreateWorkOrder(propertyId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("medium");
  const [roomId, setRoomId] = useState("");
  const [assetId, setAssetId] = useState("");
  const [scheduled, setScheduled] = useState("");
  const [takeOut, setTakeOut] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!title.trim()) return setErr("Title is required.");
    try {
      await create.mutateAsync({
        organization_id: organizationId ?? "",
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        room_id: roomId || undefined,
        asset_id: assetId || undefined,
        scheduled_for: scheduled ? new Date(scheduled).toISOString() : undefined,
        reported_by: user?.id,
        take_room_out_of_service: !!roomId && takeOut,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not create work order."); }
  }

  return (
    <Modal title="New work order" onClose={onClose}>
      <Field label="Title"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. AC not cooling" /></Field>
      <Field label="Description (optional)"><textarea className={inputCls} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priority">
          <select className={`${inputCls} capitalize`} value={priority} onChange={(e) => setPriority(e.target.value)}>
            {WO_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        <Field label="Scheduled (optional)"><input type="datetime-local" className={inputCls} value={scheduled} onChange={(e) => setScheduled(e.target.value)} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Room (optional)">
          <select className={inputCls} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">None</option>
            {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.room_number}</option>)}
          </select>
        </Field>
        <Field label="Asset (optional)">
          <select className={inputCls} value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">None</option>
            {(assets ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
      </div>
      {roomId && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={takeOut} onChange={(e) => setTakeOut(e.target.checked)} className="rounded border-slate-300" />
          Take this room out of service (set status to maintenance)
        </label>
      )}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Create" />
    </Modal>
  );
}

function CompleteWorkOrderModal({ propertyId, workOrder, onClose }: { propertyId: string; workOrder: WorkOrder; onClose: () => void }) {
  const complete = useCompleteWorkOrder(propertyId);
  const [cost, setCost] = useState("");
  const [returnRoom, setReturnRoom] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    try {
      await complete.mutateAsync({
        id: workOrder.id,
        cost: cost ? Number(cost) : undefined,
        room_id: workOrder.room?.id ?? null,
        return_room_to_service: !!workOrder.room && returnRoom,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not complete."); }
  }

  return (
    <Modal title={`Complete — ${workOrder.title}`} onClose={onClose}>
      <Field label="Cost (optional, ₦)"><input className={inputCls} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="e.g. 15000" /></Field>
      {workOrder.room && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={returnRoom} onChange={(e) => setReturnRoom(e.target.checked)} className="rounded border-slate-300" />
          Return room {workOrder.room.room_number} to service (set status to available)
        </label>
      )}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={complete.isPending} label="Mark complete" />
    </Modal>
  );
}

// ---- Assets -----------------------------------------------------------------
function AssetsTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const { data: assets, isLoading } = useAssets(propertyId);
  const [showAdd, setShowAdd] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-3">
      {writable && (
        <div className="flex justify-end">
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> Add asset
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Asset</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Location</th>
              <th className="px-4 py-3 font-medium">Warranty</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (assets ?? []).length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No assets registered yet.</td></tr>
            )}
            {(assets ?? []).map((a) => {
              const expired = a.warranty_expiry && a.warranty_expiry < today;
              return (
                <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="px-4 py-3">
                    <div className="font-medium">{a.name}</div>
                    {a.asset_tag && <div className="text-xs text-slate-400">{a.asset_tag}</div>}
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-500">{a.category ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{a.location ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {a.warranty_expiry ? (
                      <span className={expired ? "text-rose-600" : ""}>{a.warranty_expiry}{expired ? " (expired)" : ""}</span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 capitalize">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${a.status === "active" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                      {a.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {showAdd && <AddAssetModal propertyId={propertyId} onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function AddAssetModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId } = useAuth();
  const create = useCreateAsset(propertyId);
  const [f, setF] = useState({ name: "", asset_tag: "", category: "", location: "", purchase_date: "", warranty_expiry: "" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    setErr(null);
    if (!f.name.trim()) return setErr("Asset name is required.");
    try {
      await create.mutateAsync({
        organization_id: organizationId ?? "",
        name: f.name.trim(),
        asset_tag: f.asset_tag.trim() || undefined,
        category: f.category.trim() || undefined,
        location: f.location.trim() || undefined,
        purchase_date: f.purchase_date || undefined,
        warranty_expiry: f.warranty_expiry || undefined,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not add asset."); }
  }

  return (
    <Modal title="Add asset" onClose={onClose}>
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Generator 60kVA" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Asset tag"><input className={inputCls} value={f.asset_tag} onChange={(e) => set("asset_tag", e.target.value)} /></Field>
        <Field label="Category"><input className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="HVAC / power / kitchen" /></Field>
      </div>
      <Field label="Location"><input className={inputCls} value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Roof / Plant room" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Purchase date"><input type="date" className={inputCls} value={f.purchase_date} onChange={(e) => set("purchase_date", e.target.value)} /></Field>
        <Field label="Warranty expiry"><input type="date" className={inputCls} value={f.warranty_expiry} onChange={(e) => set("warranty_expiry", e.target.value)} /></Field>
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Add asset" />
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
