import { type ReactNode, useMemo, useState } from "react";
import {
  useInvoices, useFinanceSummary, useInvoice, useCreateInvoice, useRecordPayment,
  computeTotals, INVOICE_STATUSES, PAYMENT_METHODS,
  type DraftLine, type InvoiceListRow,
} from "@/hooks/useFinance";
import { useGuests } from "@/hooks/useGuests";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Trash2, Receipt } from "lucide-react";

const fmt = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const statusBadge: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  issued: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  partial: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  void: "bg-slate-100 text-slate-500 line-through dark:bg-slate-800",
  refunded: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export function FinancePage({ propertyId }: { propertyId: string | null }) {
  const { can } = useAuth();
  const [filter, setFilter] = useState<string | undefined>();
  const [showCreate, setShowCreate] = useState(false);
  const [openInvoice, setOpenInvoice] = useState<string | null>(null);

  const { data: invoices, isLoading } = useInvoices(propertyId ?? "", filter);
  const { data: summary } = useFinanceSummary(propertyId ?? "");
  const writable = can("finance:write") || can("invoices:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Finance</h1>
        {writable && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90"
          >
            <Plus size={15} /> New invoice
          </button>
        )}
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Outstanding" value={fmt(summary?.outstanding ?? 0)} accent="text-amber-600" />
        <Stat label="Collected" value={fmt(summary?.collected ?? 0)} accent="text-emerald-600" />
        <Stat label="Invoices" value={String(summary?.invoicedCount ?? 0)} />
        <Stat label="Overdue" value={String(summary?.overdueCount ?? 0)} accent={(summary?.overdueCount ?? 0) > 0 ? "text-rose-600" : undefined} />
      </div>

      {/* Filter chips */}
      <div className="flex flex-wrap gap-2">
        <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
        {INVOICE_STATUSES.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s} />
        ))}
      </div>

      {/* Invoice table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Invoice</th>
              <th className="px-4 py-3 font-medium">Guest</th>
              <th className="px-4 py-3 font-medium">Issued</th>
              <th className="px-4 py-3 text-right font-medium">Total</th>
              <th className="px-4 py-3 text-right font-medium">Balance</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
            )}
            {!isLoading && (invoices ?? []).length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                {filter ? "No invoices with this status." : "No invoices yet."}
              </td></tr>
            )}
            {(invoices ?? []).map((inv: InvoiceListRow) => {
              const balance = Number(inv.total) - Number(inv.amount_paid);
              return (
                <tr
                  key={inv.id}
                  onClick={() => setOpenInvoice(inv.id)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900"
                >
                  <td className="px-4 py-3 font-mono text-xs">{inv.invoice_number}</td>
                  <td className="px-4 py-3">{inv.guest?.full_name ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{inv.issue_date}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{fmt(inv.total)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{balance > 0.005 ? fmt(balance) : "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${statusBadge[inv.status] ?? statusBadge.draft}`}>
                      {inv.status}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <CreateInvoiceModal propertyId={propertyId} onClose={() => setShowCreate(false)} onCreated={(id) => { setShowCreate(false); setOpenInvoice(id); }} />
      )}
      {openInvoice && (
        <InvoiceDetailModal propertyId={propertyId} invoiceId={openInvoice} canPay={writable} onClose={() => setOpenInvoice(null)} />
      )}
    </div>
  );
}

// ---- Create invoice ---------------------------------------------------------
function CreateInvoiceModal({
  propertyId, onClose, onCreated,
}: { propertyId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const { organizationId } = useAuth();
  const { data: guests } = useGuests(organizationId ?? "");
  const create = useCreateInvoice(propertyId);

  const [guestId, setGuestId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [discount, setDiscount] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ description: "", quantity: 1, unit_price: 0, tax_rate: 0 }]);
  const [err, setErr] = useState<string | null>(null);

  const totals = useMemo(() => computeTotals(lines, Number(discount) || 0), [lines, discount]);

  function setLine(i: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() { setLines((p) => [...p, { description: "", quantity: 1, unit_price: 0, tax_rate: 0 }]); }
  function removeLine(i: number) { setLines((p) => p.filter((_, idx) => idx !== i)); }

  async function submit() {
    setErr(null);
    const valid = lines.filter((l) => l.description.trim() && l.quantity > 0);
    if (valid.length === 0) return setErr("Add at least one line item with a description and quantity.");
    try {
      const id = await create.mutateAsync({
        organization_id: organizationId ?? "",
        guest_id: guestId || undefined,
        due_date: dueDate || undefined,
        notes: notes.trim() || undefined,
        discount_amount: Number(discount) || 0,
        lines: valid,
      });
      onCreated(id as string);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create invoice.");
    }
  }

  const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  return (
    <Modal title="New invoice" wide onClose={onClose}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block space-y-1 sm:col-span-1">
          <span className="text-xs font-medium text-slate-500">Guest (optional)</span>
          <select value={guestId} onChange={(e) => setGuestId(e.target.value)} className={input}>
            <option value="">Walk-in / none</option>
            {(guests ?? []).map((g) => <option key={g.id} value={g.id}>{g.full_name}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Due date (optional)</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={input} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Discount (₦)</span>
          <input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="numeric" className={input} />
        </label>
      </div>

      {/* Line items */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-slate-500">Line items</div>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-12 items-center gap-2">
              <input
                placeholder="Description (e.g. Room — Deluxe, 2 nights)"
                value={l.description}
                onChange={(e) => setLine(i, { description: e.target.value })}
                className={`${input} col-span-5`}
              />
              <input
                placeholder="Qty" inputMode="decimal" value={l.quantity}
                onChange={(e) => setLine(i, { quantity: Number(e.target.value) || 0 })}
                className={`${input} col-span-2 text-right`}
              />
              <input
                placeholder="Unit ₦" inputMode="decimal" value={l.unit_price}
                onChange={(e) => setLine(i, { unit_price: Number(e.target.value) || 0 })}
                className={`${input} col-span-2 text-right`}
              />
              <input
                placeholder="Tax %" inputMode="decimal" value={l.tax_rate}
                onChange={(e) => setLine(i, { tax_rate: Number(e.target.value) || 0 })}
                className={`${input} col-span-2 text-right`}
              />
              <button
                onClick={() => removeLine(i)}
                disabled={lines.length === 1}
                className="col-span-1 grid place-items-center text-slate-400 hover:text-rose-600 disabled:opacity-30"
                aria-label="Remove line"
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        <button onClick={addLine} className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
          <Plus size={14} /> Add line
        </button>
      </div>

      {/* Totals */}
      <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
        <Row label="Subtotal" value={fmt(totals.subtotal)} />
        <Row label="Tax" value={fmt(totals.tax)} />
        <Row label="Discount" value={"− " + fmt(Number(discount) || 0)} />
        <div className="border-t border-slate-200 pt-1 dark:border-slate-700">
          <Row label="Total" value={fmt(totals.total)} bold />
        </div>
      </div>

      <label className="block space-y-1">
        <span className="text-xs font-medium text-slate-500">Notes (optional)</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={input} />
      </label>

      {err && <p className="text-sm text-rose-600">{err}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
        <button onClick={submit} disabled={create.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
          {create.isPending ? "Creating…" : "Create invoice"}
        </button>
      </div>
    </Modal>
  );
}

// ---- Invoice detail + record payment ---------------------------------------
function InvoiceDetailModal({
  propertyId, invoiceId, canPay, onClose,
}: { propertyId: string; invoiceId: string; canPay: boolean; onClose: () => void }) {
  const { organizationId, user } = useAuth();
  const { data: inv, isLoading } = useInvoice(invoiceId);
  const record = useRecordPayment(propertyId);

  const balance = inv ? Number(inv.total) - Number(inv.amount_paid) : 0;
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function pay() {
    setErr(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) return setErr("Enter a payment amount.");
    if (!inv) return;
    try {
      await record.mutateAsync({
        organization_id: organizationId ?? "",
        invoice_id: inv.id,
        guest_id: undefined,
        amount: amt,
        method,
        reference: reference.trim() || undefined,
        received_by: user?.id,
        invoice_total: Number(inv.total),
        invoice_paid: Number(inv.amount_paid),
      });
      setAmount(""); setReference("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not record payment.");
    }
  }

  const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  return (
    <Modal title={inv ? inv.invoice_number : "Invoice"} wide onClose={onClose}>
      {isLoading || !inv ? (
        <div className="py-8 text-center text-slate-400">Loading invoice…</div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="text-slate-500">
              {inv.guest?.full_name ?? "Walk-in"} · issued {inv.issue_date}
              {inv.due_date ? ` · due ${inv.due_date}` : ""}
            </div>
            <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${statusBadge[inv.status] ?? statusBadge.draft}`}>
              {inv.status}
            </span>
          </div>

          {/* Items */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
                <tr>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 text-right font-medium">Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Unit</th>
                  <th className="px-3 py-2 text-right font-medium">Tax</th>
                  <th className="px-3 py-2 text-right font-medium">Line</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inv.items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2">{it.description}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{it.quantity}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmt(it.unit_price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{it.tax_rate}%</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmt(it.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ml-auto w-full max-w-xs space-y-1 text-sm">
            <Row label="Subtotal" value={fmt(inv.subtotal)} />
            <Row label="Tax" value={fmt(inv.tax_amount)} />
            <Row label="Discount" value={"− " + fmt(inv.discount_amount)} />
            <Row label="Total" value={fmt(inv.total)} bold />
            <Row label="Paid" value={fmt(inv.amount_paid)} />
            <div className="border-t border-slate-200 pt-1 dark:border-slate-700">
              <Row label="Balance" value={fmt(balance)} bold />
            </div>
          </div>

          {/* Payments */}
          {inv.payments.length > 0 && (
            <div>
              <div className="mb-1 text-xs font-medium text-slate-500">Payments</div>
              <div className="space-y-1 text-sm">
                {inv.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-800">
                    <span className="capitalize text-slate-600 dark:text-slate-300">
                      {p.method.replace(/_/g, " ")}{p.reference ? ` · ${p.reference}` : ""}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="text-slate-400">{new Date(p.paid_at).toLocaleDateString()}</span>
                      <span className="tabular-nums">{fmt(p.amount)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Record payment */}
          {canPay && balance > 0.005 && (
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="mb-2 text-xs font-medium text-slate-500">Record payment</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <input
                  placeholder={`Amount (bal ${fmt(balance)})`} inputMode="decimal"
                  value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} sm:col-span-1`}
                />
                <select value={method} onChange={(e) => setMethod(e.target.value)} className={`${input} capitalize`}>
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ")}</option>)}
                </select>
                <input placeholder="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} className={input} />
                <button onClick={pay} disabled={record.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
                  {record.isPending ? "Saving…" : "Record"}
                </button>
              </div>
              <button
                onClick={() => setAmount(String(balance))}
                className="mt-2 text-xs text-brand hover:underline"
              >
                Pay full balance
              </button>
              {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

// ---- Shared primitives ------------------------------------------------------
function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div
        className={`my-8 w-full ${wide ? "max-w-2xl" : "max-w-md"} space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <Receipt size={18} className="text-brand" />
          <h2 className="text-lg font-semibold">{title}</h2>
        </div>
        {children}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold" : "text-slate-500"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 text-lg font-semibold tabular-nums ${accent ?? ""}`}>{value}</div>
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
