import { type ReactNode, useMemo, useState } from "react";
import {
  useInventoryItems, useCreateInventoryItem, useAdjustStock,
  useSuppliers, useCreateSupplier,
  usePurchaseOrders, usePurchaseOrder, useCreatePurchaseOrder, useReceivePurchaseOrder,
  PO_STATUSES, STOCK_REASONS,
  type InventoryItem, type DraftPOLine, type POItem,
} from "@/hooks/useInventory";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Trash2, Package, Truck, ClipboardList, AlertTriangle } from "lucide-react";

const money = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const num = (n: number) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

type Tab = "stock" | "suppliers" | "orders";

const poBadge: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  submitted: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  approved: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  received: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  partially_received: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  cancelled: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export function InventoryPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("stock");
  const writable = can("inventory:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  const tabs: { key: Tab; label: string; icon: ReactNode }[] = [
    { key: "stock", label: "Stock", icon: <Package size={16} /> },
    { key: "suppliers", label: "Suppliers", icon: <Truck size={16} /> },
    { key: "orders", label: "Purchase Orders", icon: <ClipboardList size={16} /> },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Inventory &amp; Procurement</h1>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${
              tab === t.key
                ? "bg-brand text-brand-fg"
                : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {tab === "stock" && <StockTab propertyId={propertyId} writable={writable} />}
      {tab === "suppliers" && <SuppliersTab writable={writable} />}
      {tab === "orders" && <OrdersTab propertyId={propertyId} writable={writable} />}
    </div>
  );
}

// ---- Stock ------------------------------------------------------------------
function StockTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const [lowOnly, setLowOnly] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [adjust, setAdjust] = useState<InventoryItem | null>(null);
  const { data: items, isLoading } = useInventoryItems(propertyId, lowOnly);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Chip active={!lowOnly} onClick={() => setLowOnly(false)} label="All items" />
          <Chip active={lowOnly} onClick={() => setLowOnly(true)} label="Low stock" />
        </div>
        {writable && (
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> Add item
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Item</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 text-right font-medium">On hand</th>
              <th className="px-4 py-3 text-right font-medium">Reorder</th>
              <th className="px-4 py-3 text-right font-medium">Unit cost</th>
              {writable && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (items ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">{lowOnly ? "Nothing below reorder level." : "No inventory items yet."}</td></tr>
            )}
            {(items ?? []).map((it) => {
              const low = Number(it.quantity) <= Number(it.reorder_level);
              return (
                <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                  <td className="px-4 py-3">
                    <div className="font-medium">{it.name}</div>
                    {it.sku && <div className="text-xs text-slate-400">{it.sku}</div>}
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-500">{it.category ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <span className={low ? "inline-flex items-center gap-1 font-medium text-amber-600" : ""}>
                      {low && <AlertTriangle size={13} />}
                      {num(it.quantity)} {it.unit}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-500">{num(it.reorder_level)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{money(it.unit_cost)}</td>
                  {writable && (
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setAdjust(it)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                        Adjust
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showAdd && <AddItemModal propertyId={propertyId} onClose={() => setShowAdd(false)} />}
      {adjust && <AdjustStockModal propertyId={propertyId} item={adjust} onClose={() => setAdjust(null)} />}
    </div>
  );
}

function AddItemModal({ propertyId, onClose }: { propertyId: string; onClose: () => void }) {
  const { organizationId } = useAuth();
  const create = useCreateInventoryItem(propertyId);
  const [f, setF] = useState({ name: "", sku: "", category: "", unit: "unit", quantity: "0", reorder_level: "0", unit_cost: "0" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    setErr(null);
    if (!f.name.trim()) return setErr("Item name is required.");
    try {
      await create.mutateAsync({
        organization_id: organizationId ?? "",
        name: f.name.trim(),
        sku: f.sku.trim() || undefined,
        category: f.category.trim() || undefined,
        unit: f.unit.trim() || "unit",
        quantity: Number(f.quantity) || 0,
        reorder_level: Number(f.reorder_level) || 0,
        unit_cost: Number(f.unit_cost) || 0,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not add item."); }
  }

  return (
    <Modal title="Add inventory item" onClose={onClose}>
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Bath towels" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="SKU (optional)"><input className={inputCls} value={f.sku} onChange={(e) => set("sku", e.target.value)} /></Field>
        <Field label="Category"><input className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="linen / food / supplies" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Unit"><input className={inputCls} value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="unit / kg / box" /></Field>
        <Field label="Unit cost (₦)"><input className={inputCls} inputMode="decimal" value={f.unit_cost} onChange={(e) => set("unit_cost", e.target.value)} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Opening quantity"><input className={inputCls} inputMode="decimal" value={f.quantity} onChange={(e) => set("quantity", e.target.value)} /></Field>
        <Field label="Reorder level"><input className={inputCls} inputMode="decimal" value={f.reorder_level} onChange={(e) => set("reorder_level", e.target.value)} /></Field>
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Add item" />
    </Modal>
  );
}

function AdjustStockModal({ propertyId, item, onClose }: { propertyId: string; item: InventoryItem; onClose: () => void }) {
  const { organizationId, user } = useAuth();
  const adjust = useAdjustStock(propertyId);
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("purchase");
  const [err, setErr] = useState<string | null>(null);

  const delta = (direction === "in" ? 1 : -1) * (Number(amount) || 0);
  const projected = Number(item.quantity) + delta;

  async function submit() {
    setErr(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) return setErr("Enter an amount.");
    if (projected < 0) return setErr("Adjustment would drop stock below zero.");
    try {
      await adjust.mutateAsync({
        organization_id: organizationId ?? "",
        item_id: item.id,
        current_quantity: Number(item.quantity),
        change: delta,
        reason,
        created_by: user?.id,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not adjust stock."); }
  }

  return (
    <Modal title={`Adjust — ${item.name}`} onClose={onClose}>
      <p className="text-sm text-slate-500">On hand: <span className="tabular-nums">{num(item.quantity)} {item.unit}</span></p>
      <div className="flex gap-2">
        <button onClick={() => { setDirection("in"); setReason("purchase"); }} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${direction === "in" ? "border-brand bg-brand/10 text-brand" : "border-slate-300 dark:border-slate-700"}`}>Stock in</button>
        <button onClick={() => { setDirection("out"); setReason("issue"); }} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium ${direction === "out" ? "border-brand bg-brand/10 text-brand" : "border-slate-300 dark:border-slate-700"}`}>Stock out</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount"><input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Reason">
          <select className={`${inputCls} capitalize`} value={reason} onChange={(e) => setReason(e.target.value)}>
            {STOCK_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
      </div>
      <p className="text-sm text-slate-500">New on hand: <span className={`tabular-nums font-medium ${projected < 0 ? "text-rose-600" : ""}`}>{num(projected)} {item.unit}</span></p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={adjust.isPending} label="Apply" />
    </Modal>
  );
}

// ---- Suppliers --------------------------------------------------------------
function SuppliersTab({ writable }: { writable: boolean }) {
  const { organizationId } = useAuth();
  const { data: suppliers, isLoading } = useSuppliers(organizationId ?? "");
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div className="space-y-3">
      {writable && (
        <div className="flex justify-end">
          <button onClick={() => setShowAdd(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> Add supplier
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Supplier</th>
              <th className="px-4 py-3 font-medium">Contact</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Email</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (suppliers ?? []).length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No suppliers yet.</td></tr>
            )}
            {(suppliers ?? []).map((s) => (
              <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3 text-slate-500">{s.contact_person ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{s.phone ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{s.email ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showAdd && <AddSupplierModal onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function AddSupplierModal({ onClose }: { onClose: () => void }) {
  const { organizationId } = useAuth();
  const create = useCreateSupplier(organizationId ?? "");
  const [f, setF] = useState({ name: "", contact_person: "", phone: "", email: "", address: "" });
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  async function submit() {
    setErr(null);
    if (!f.name.trim()) return setErr("Supplier name is required.");
    try {
      await create.mutateAsync({
        name: f.name.trim(),
        contact_person: f.contact_person.trim() || undefined,
        phone: f.phone.trim() || undefined,
        email: f.email.trim() || undefined,
        address: f.address.trim() || undefined,
      });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not add supplier."); }
  }

  return (
    <Modal title="Add supplier" onClose={onClose}>
      <Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Contact person"><input className={inputCls} value={f.contact_person} onChange={(e) => set("contact_person", e.target.value)} /></Field>
        <Field label="Phone"><input className={inputCls} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
      </div>
      <Field label="Email"><input className={inputCls} value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
      <Field label="Address (optional)"><input className={inputCls} value={f.address} onChange={(e) => set("address", e.target.value)} /></Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Add supplier" />
    </Modal>
  );
}

// ---- Purchase orders --------------------------------------------------------
function OrdersTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const [filter, setFilter] = useState<string | undefined>();
  const [showCreate, setShowCreate] = useState(false);
  const [openPO, setOpenPO] = useState<string | null>(null);
  const { data: orders, isLoading } = usePurchaseOrders(propertyId, filter);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
          {PO_STATUSES.map((s) => <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s.replace(/_/g, " ")} />)}
        </div>
        {writable && (
          <button onClick={() => setShowCreate(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> New PO
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">PO</th>
              <th className="px-4 py-3 font-medium">Supplier</th>
              <th className="px-4 py-3 font-medium">Expected</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (orders ?? []).length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">{filter ? "No POs with this status." : "No purchase orders yet."}</td></tr>
            )}
            {(orders ?? []).map((po) => (
              <tr key={po.id} onClick={() => setOpenPO(po.id)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3 font-mono text-xs">{po.po_number}</td>
                <td className="px-4 py-3">{po.supplier?.name ?? "—"}</td>
                <td className="px-4 py-3 text-slate-500">{po.expected_date ?? "—"}</td>
                <td className="px-4 py-3 text-right tabular-nums">{money(po.total)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${poBadge[po.status] ?? poBadge.draft}`}>{po.status.replace(/_/g, " ")}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && <CreatePOModal propertyId={propertyId} onClose={() => setShowCreate(false)} onCreated={(id) => { setShowCreate(false); setOpenPO(id); }} />}
      {openPO && <PODetailModal propertyId={propertyId} poId={openPO} canReceive={writable} onClose={() => setOpenPO(null)} />}
    </div>
  );
}

function CreatePOModal({ propertyId, onClose, onCreated }: { propertyId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const { organizationId } = useAuth();
  const { data: suppliers } = useSuppliers(organizationId ?? "");
  const { data: items } = useInventoryItems(propertyId);
  const create = useCreatePurchaseOrder(propertyId);

  const [supplierId, setSupplierId] = useState("");
  const [expected, setExpected] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftPOLine[]>([{ item_id: null, description: "", quantity: 1, unit_cost: 0 }]);
  const [err, setErr] = useState<string | null>(null);

  const total = useMemo(() => lines.reduce((a, l) => a + l.quantity * l.unit_cost, 0), [lines]);
  const setLine = (i: number, patch: Partial<DraftPOLine>) => setLines((p) => p.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  // Picking an existing item auto-fills description + unit cost.
  function pickItem(i: number, itemId: string) {
    const it = (items ?? []).find((x) => x.id === itemId);
    setLine(i, it ? { item_id: it.id, description: it.name, unit_cost: Number(it.unit_cost) } : { item_id: null });
  }

  async function submit() {
    setErr(null);
    const valid = lines.filter((l) => l.description.trim() && l.quantity > 0);
    if (valid.length === 0) return setErr("Add at least one line with a description and quantity.");
    try {
      const id = await create.mutateAsync({
        organization_id: organizationId ?? "",
        supplier_id: supplierId || undefined,
        expected_date: expected || undefined,
        notes: notes.trim() || undefined,
        lines: valid,
      });
      onCreated(id as string);
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not create PO."); }
  }

  return (
    <Modal title="New purchase order" wide onClose={onClose}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Supplier">
          <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Select supplier…</option>
            {(suppliers ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Expected date (optional)"><input type="date" className={inputCls} value={expected} onChange={(e) => setExpected(e.target.value)} /></Field>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium text-slate-500">Lines</div>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-12 items-center gap-2">
            <select className={`${inputCls} col-span-3`} value={l.item_id ?? ""} onChange={(e) => pickItem(i, e.target.value)}>
              <option value="">Custom</option>
              {(items ?? []).map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
            </select>
            <input className={`${inputCls} col-span-4`} placeholder="Description" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
            <input className={`${inputCls} col-span-2 text-right`} placeholder="Qty" inputMode="decimal" value={l.quantity} onChange={(e) => setLine(i, { quantity: Number(e.target.value) || 0 })} />
            <input className={`${inputCls} col-span-2 text-right`} placeholder="Unit ₦" inputMode="decimal" value={l.unit_cost} onChange={(e) => setLine(i, { unit_cost: Number(e.target.value) || 0 })} />
            <button onClick={() => setLines((p) => p.filter((_, idx) => idx !== i))} disabled={lines.length === 1} className="col-span-1 grid place-items-center text-slate-400 hover:text-rose-600 disabled:opacity-30" aria-label="Remove line"><Trash2 size={16} /></button>
          </div>
        ))}
        <button onClick={() => setLines((p) => [...p, { item_id: null, description: "", quantity: 1, unit_cost: 0 }])} className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
          <Plus size={14} /> Add line
        </button>
      </div>

      <div className="ml-auto flex w-full max-w-xs justify-between border-t border-slate-200 pt-2 text-sm font-semibold dark:border-slate-700">
        <span>Total</span><span className="tabular-nums">{money(total)}</span>
      </div>

      <Field label="Notes (optional)"><textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <Actions onClose={onClose} onSubmit={submit} loading={create.isPending} label="Create PO" />
    </Modal>
  );
}

function PODetailModal({ propertyId, poId, canReceive, onClose }: { propertyId: string; poId: string; canReceive: boolean; onClose: () => void }) {
  const { organizationId, user } = useAuth();
  const { data: po, isLoading } = usePurchaseOrder(poId);
  const receive = useReceivePurchaseOrder(propertyId);
  const [err, setErr] = useState<string | null>(null);

  const canDoReceive = canReceive && po && !["received", "cancelled"].includes(po.status);

  async function doReceive() {
    setErr(null);
    if (!po) return;
    try {
      await receive.mutateAsync({
        organization_id: organizationId ?? "",
        po_id: po.id,
        items: po.items as POItem[],
        created_by: user?.id,
      });
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not receive order."); }
  }

  return (
    <Modal title={po ? po.po_number : "Purchase order"} wide onClose={onClose}>
      {isLoading || !po ? (
        <div className="py-8 text-center text-slate-400">Loading…</div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="text-slate-500">{po.supplier?.name ?? "No supplier"}{po.expected_date ? ` · expected ${po.expected_date}` : ""}</div>
            <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${poBadge[po.status] ?? poBadge.draft}`}>{po.status.replace(/_/g, " ")}</span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
                <tr>
                  <th className="px-3 py-2 font-medium">Item</th>
                  <th className="px-3 py-2 text-right font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Received</th>
                  <th className="px-3 py-2 text-right font-medium">Unit</th>
                  <th className="px-3 py-2 text-right font-medium">Line</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {po.items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">{it.description}{!it.item_id && <span className="ml-1 text-xs text-slate-400">(unlinked)</span>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(it.quantity)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{num(it.received_qty)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(it.unit_cost)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(it.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ml-auto flex w-full max-w-xs justify-between text-sm font-semibold">
            <span>Total</span><span className="tabular-nums">{money(po.total)}</span>
          </div>

          <p className="text-xs text-slate-400">
            Receiving marks all lines fully received and increases on-hand stock for linked items (an unlinked line records no stock movement).
          </p>
          {err && <p className="text-sm text-rose-600">{err}</p>}

          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Close</button>
            {canDoReceive && (
              <button onClick={doReceive} disabled={receive.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
                {receive.isPending ? "Receiving…" : "Receive order"}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

// ---- Shared primitives ------------------------------------------------------
const inputCls = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className={`my-8 w-full ${wide ? "max-w-2xl" : "max-w-md"} space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900`} onClick={(e) => e.stopPropagation()}>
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
