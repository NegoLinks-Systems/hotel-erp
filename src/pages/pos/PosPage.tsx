import { type ReactNode, useMemo, useState } from "react";
import {
  usePosItems, useSavePosItems, usePostFolioCharge, usePosSale,
  POS_METHODS, type PosItem, type CartLine,
} from "@/hooks/usePos";
import { useInHouse } from "@/hooks/useFrontDesk";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Minus, Trash2, ShoppingCart, BedDouble, CreditCard, Settings2, X, Check } from "lucide-react";

const money = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export function PosPage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const writable = can("pos:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }
  if (!writable) {
    return <div className="text-slate-500">You don't have access to the point of sale.</div>;
  }

  return <PosTerminal propertyId={propertyId} />;
}

function PosTerminal({ propertyId }: { propertyId: string }) {
  const { organizationId, user } = useAuth();
  const { data: items } = usePosItems(propertyId);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [managing, setManaging] = useState(false);
  const [checkout, setCheckout] = useState<null | "room" | "pay">(null);

  const total = useMemo(() => cart.reduce((a, l) => a + l.price * l.qty, 0), [cart]);

  function addToCart(name: string, price: number) {
    setCart((prev) => {
      const i = prev.findIndex((l) => l.name === name && l.price === price);
      if (i >= 0) {
        const next = [...prev];
        next[i] = { ...next[i], qty: next[i].qty + 1 };
        return next;
      }
      return [...prev, { name, price, qty: 1 }];
    });
  }
  function setQty(i: number, delta: number) {
    setCart((prev) => prev.flatMap((l, idx) => {
      if (idx !== i) return [l];
      const qty = l.qty + delta;
      return qty <= 0 ? [] : [{ ...l, qty }];
    }));
  }
  function removeLine(i: number) { setCart((prev) => prev.filter((_, idx) => idx !== i)); }
  function clearCart() { setCart([]); }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Point of Sale</h1>
        <button onClick={() => setManaging(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
          <Settings2 size={15} /> Manage items
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Item palette + custom add */}
        <div className="space-y-3 lg:col-span-3">
          <CustomAdd onAdd={addToCart} />
          {(items ?? []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-400 dark:border-slate-700">
              No quick items yet. Add some via “Manage items”, or use the custom line above.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(items ?? []).map((it, i) => (
                <button
                  key={i}
                  onClick={() => addToCart(it.name, it.price)}
                  className="rounded-xl border border-slate-200 p-3 text-left hover:border-brand hover:bg-brand/5 dark:border-slate-800"
                >
                  <div className="text-sm font-medium leading-tight">{it.name}</div>
                  <div className="mt-1 text-xs text-slate-500">{money(it.price)}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Cart */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <ShoppingCart size={16} className="text-brand" />
              <span className="font-medium">Cart</span>
              {cart.length > 0 && <button onClick={clearCart} className="ml-auto text-xs text-slate-400 hover:text-rose-600">Clear</button>}
            </div>

            <div className="max-h-[40vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {cart.length === 0 && <div className="px-4 py-8 text-center text-sm text-slate-400">Tap items to add them.</div>}
              {cart.map((l, i) => (
                <div key={i} className="flex items-center gap-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{l.name}</div>
                    <div className="text-xs text-slate-400">{money(l.price)} × {l.qty}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setQty(i, -1)} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"><Minus size={13} /></button>
                    <span className="w-6 text-center text-sm tabular-nums">{l.qty}</span>
                    <button onClick={() => setQty(i, 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"><Plus size={13} /></button>
                    <button onClick={() => removeLine(i)} className="ml-1 text-slate-300 hover:text-rose-600"><Trash2 size={14} /></button>
                  </div>
                  <div className="w-20 text-right text-sm tabular-nums">{money(l.price * l.qty)}</div>
                </div>
              ))}
            </div>

            <div className="space-y-3 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="flex items-center justify-between font-semibold">
                <span>Total</span><span className="tabular-nums">{money(total)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setCheckout("room")}
                  disabled={cart.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <BedDouble size={15} /> Charge to room
                </button>
                <button
                  onClick={() => setCheckout("pay")}
                  disabled={cart.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-2.5 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-40"
                >
                  <CreditCard size={15} /> Pay now
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {managing && <ManageItemsModal propertyId={propertyId} current={items ?? []} onClose={() => setManaging(false)} />}
      {checkout === "room" && (
        <ChargeToRoomModal
          propertyId={propertyId} organizationId={organizationId ?? ""} cart={cart} total={total}
          onClose={() => setCheckout(null)} onDone={() => { setCheckout(null); clearCart(); }}
        />
      )}
      {checkout === "pay" && (
        <PayNowModal
          propertyId={propertyId} organizationId={organizationId ?? ""} userId={user?.id} cart={cart} total={total}
          onClose={() => setCheckout(null)} onDone={() => { setCheckout(null); clearCart(); }}
        />
      )}
    </div>
  );
}

// ---- Custom line entry ------------------------------------------------------
function CustomAdd({ onAdd }: { onAdd: (name: string, price: number) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const input = "rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  function add() {
    const p = Number(price);
    if (!name.trim() || !p || p <= 0) return;
    onAdd(name.trim(), p);
    setName(""); setPrice("");
  }

  return (
    <div className="flex gap-2">
      <input className={`${input} flex-1`} placeholder="Custom item" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      <input className={`${input} w-28 text-right`} placeholder="Price ₦" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
      <button onClick={add} className="grid w-10 shrink-0 place-items-center rounded-lg bg-brand text-brand-fg hover:opacity-90"><Plus size={16} /></button>
    </div>
  );
}

// ---- Charge to room ---------------------------------------------------------
function ChargeToRoomModal({
  propertyId, organizationId, cart, total, onClose, onDone,
}: { propertyId: string; organizationId: string; cart: CartLine[]; total: number; onClose: () => void; onDone: () => void }) {
  const { data: inHouse, isLoading } = useInHouse(propertyId);
  const charge = usePostFolioCharge(propertyId);
  const [stayId, setStayId] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    const stay = (inHouse ?? []).find((s) => s.id === stayId);
    if (!stay || !stay.guest?.id) return setErr("Select an in-house guest.");
    try {
      await charge.mutateAsync({
        organization_id: organizationId,
        guest_id: stay.guest.id,
        reservation_id: stay.reservation?.id,
        cart,
        note: `POS charge · Room ${stay.room?.room_number ?? ""}`.trim(),
      });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not post charge."); }
  }

  return (
    <Modal title="Charge to room" onClose={onClose}>
      <p className="text-sm text-slate-500">Posts {money(total)} to an in-house guest's folio, settled at check-out.</p>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-500">In-house guest</span>
        <select className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" value={stayId} onChange={(e) => setStayId(e.target.value)}>
          <option value="">{isLoading ? "Loading…" : "Select guest / room…"}</option>
          {(inHouse ?? []).map((s) => (
            <option key={s.id} value={s.id}>{s.room?.room_number ? `Rm ${s.room.room_number} · ` : ""}{s.guest?.full_name ?? "Guest"}</option>
          ))}
        </select>
        {!isLoading && (inHouse ?? []).length === 0 && <span className="text-xs text-amber-600">No guests are currently checked in.</span>}
      </label>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
        <button onClick={submit} disabled={charge.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
          {charge.isPending ? "Posting…" : `Post ${money(total)}`}
        </button>
      </div>
    </Modal>
  );
}

// ---- Pay now ----------------------------------------------------------------
function PayNowModal({
  propertyId, organizationId, userId, cart, total, onClose, onDone,
}: { propertyId: string; organizationId: string; userId?: string; cart: CartLine[]; total: number; onClose: () => void; onDone: () => void }) {
  const sale = usePosSale(propertyId);
  const [method, setMethod] = useState("cash");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    try {
      await sale.mutateAsync({ organization_id: organizationId, cart, method, received_by: userId });
      onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not complete sale."); }
  }

  return (
    <Modal title="Take payment" onClose={onClose}>
      <div className="rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-900">
        <div className="text-xs text-slate-500">Amount due</div>
        <div className="text-2xl font-semibold tabular-nums">{money(total)}</div>
      </div>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-500">Payment method</span>
        <select className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm capitalize dark:border-slate-700" value={method} onChange={(e) => setMethod(e.target.value)}>
          {POS_METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ")}</option>)}
        </select>
      </label>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
        <button onClick={submit} disabled={sale.isPending} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
          <Check size={15} /> {sale.isPending ? "Processing…" : "Complete sale"}
        </button>
      </div>
    </Modal>
  );
}

// ---- Manage quick items -----------------------------------------------------
function ManageItemsModal({ propertyId, current, onClose }: { propertyId: string; current: PosItem[]; onClose: () => void }) {
  const save = useSavePosItems(propertyId);
  const [items, setItems] = useState<PosItem[]>(current);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const input = "rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  function addItem() {
    const p = Number(price);
    if (!name.trim() || !p || p <= 0) return;
    setItems((prev) => [...prev, { name: name.trim(), price: p }]);
    setName(""); setPrice("");
  }
  function removeItem(i: number) { setItems((prev) => prev.filter((_, idx) => idx !== i)); }

  async function persist() {
    setErr(null);
    try { await save.mutateAsync(items); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not save items."); }
  }

  return (
    <Modal title="Quick items" onClose={onClose}>
      <p className="text-sm text-slate-500">Common products that appear as tap-to-add buttons on the terminal.</p>
      <div className="flex gap-2">
        <input className={`${input} flex-1`} placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addItem()} />
        <input className={`${input} w-28 text-right`} placeholder="Price ₦" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addItem()} />
        <button onClick={addItem} className="grid w-10 shrink-0 place-items-center rounded-lg bg-brand text-brand-fg hover:opacity-90"><Plus size={16} /></button>
      </div>
      <div className="max-h-64 space-y-1 overflow-y-auto">
        {items.length === 0 && <p className="py-4 text-center text-sm text-slate-400">No items yet.</p>}
        {items.map((it, i) => (
          <div key={i} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
            <span className="font-medium">{it.name}</span>
            <span className="flex items-center gap-3">
              <span className="tabular-nums text-slate-500">{money(it.price)}</span>
              <button onClick={() => removeItem(i)} className="text-slate-300 hover:text-rose-600"><X size={15} /></button>
            </span>
          </div>
        ))}
      </div>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
        <button onClick={persist} disabled={save.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">{save.isPending ? "Saving…" : "Save items"}</button>
      </div>
    </Modal>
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
