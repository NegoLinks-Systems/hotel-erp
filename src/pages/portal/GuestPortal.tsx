import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import {
  useMyGuestRecord, useMyReservations, useMyInvoices, useLeaveFeedback,
  type MyReservation,
} from "@/hooks/useGuestPortal";
import { useAuth } from "@/contexts/AuthContext";
import { LogOut, Star, BedDouble, Receipt, MessageSquare, Sparkles, CalendarDays } from "lucide-react";

const money = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

const resBadge: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700", confirmed: "bg-blue-100 text-blue-700",
  checked_in: "bg-emerald-100 text-emerald-700", checked_out: "bg-slate-200 text-slate-600",
  cancelled: "bg-rose-100 text-rose-700", no_show: "bg-rose-100 text-rose-700", waitlisted: "bg-slate-200 text-slate-600",
};
const invBadge: Record<string, string> = {
  draft: "bg-slate-200 text-slate-600", issued: "bg-blue-100 text-blue-700",
  partial: "bg-amber-100 text-amber-700", paid: "bg-emerald-100 text-emerald-700",
  void: "bg-slate-200 text-slate-500", refunded: "bg-rose-100 text-rose-700",
};

export function GuestPortal() {
  const { user, profile, signOut } = useAuth();
  const { data: guest, isLoading } = useMyGuestRecord(user?.id);
  const qc = useQueryClient();
  const [payNotice, setPayNotice] = useState<string | null>(null);

  // When Paystack redirects back with ?reference=…, confirm the payment and
  // refresh the folio, then strip the param so a refresh doesn't re-verify.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref");
    if (!reference) return;
    (async () => {
      try {
        const { data } = await supabase.functions.invoke("pay", { body: { action: "verify", reference } });
        if (data?.status === "success") {
          setPayNotice("Payment received — thank you! Your folio has been updated.");
          qc.invalidateQueries({ queryKey: ["my-invoices"] });
        } else {
          setPayNotice("We couldn't confirm that payment. If you were charged, please contact the front desk.");
        }
      } catch {
        setPayNotice("We couldn't confirm that payment. If you were charged, please contact the front desk.");
      } finally {
        window.history.replaceState({}, "", window.location.pathname);
      }
    })();
  }, [qc]);

  if (isLoading) {
    return <div className="grid h-screen place-items-center text-slate-400">Loading your portal…</div>;
  }

  // Logged in, but this auth account isn't linked to a guest profile (and has no
  // staff role either) — give a clear, friendly dead-end rather than a blank app.
  if (!guest) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 p-6 dark:bg-slate-950">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <Sparkles className="mx-auto mb-3 text-brand" size={28} />
          <h1 className="text-lg font-semibold">Welcome{profile ? `, ${displayName(profile)}` : ""}</h1>
          <p className="mt-2 text-sm text-slate-500">
            This account isn't linked to a guest profile yet. If you're a staff member, ask your administrator to assign your role; if you're a guest, the front desk can link your booking to this email.
          </p>
          <button onClick={() => signOut()} className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-primary)" }}>
      {/* Top bar */}
      <header style={{ background: "var(--bg-surface)", borderBottom: "1px solid var(--bg-border)" }}>
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl font-black text-sm"
              style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>N</div>
            <div>
              <div className="text-sm font-bold leading-tight"
                style={{ background: "linear-gradient(135deg,#D4AF37,#F0D060)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                NegoLinks
              </div>
              <div className="text-xs leading-tight" style={{ color: "var(--text-muted)" }}>
                Welcome back, {guest.full_name.split(" ")[0]}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {guest.is_vip && (
              <span className="rounded-full px-2 py-0.5 text-xs font-bold"
                style={{ background: "var(--accent-glow)", border: "1px solid var(--accent-border)", color: "var(--accent-light)" }}>VIP</span>
            )}
            <span className="hidden text-xs sm:inline" style={{ color: "var(--text-muted)" }}>{guest.loyalty_points.toLocaleString()} pts</span>
            <button onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition hover:bg-white/5"
              style={{ border: "1px solid var(--bg-border)", color: "var(--text-secondary)" }}>
              <LogOut size={14} /> <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-8 px-5 py-8">
        {payNotice && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            {payNotice}
          </div>
        )}
        <StaysSection guestId={guest.id} />
        <FolioSection guestId={guest.id} guestEmail={guest.email} />
        <FeedbackSection guestId={guest.id} organizationId={guest.organization_id} />
      </main>
    </div>
  );
}

function displayName(profile: unknown): string {
  const p = profile as { full_name?: string; first_name?: string } | null;
  return p?.full_name || p?.first_name || "there";
}

// ---- Stays ------------------------------------------------------------------
function StaysSection({ guestId }: { guestId: string }) {
  const { data: reservations, isLoading } = useMyReservations(guestId);

  return (
    <section className="space-y-3">
      <SectionHeader icon={<BedDouble size={18} />} title="My stays" />
      {isLoading ? (
        <Skeleton />
      ) : (reservations ?? []).length === 0 ? (
        <Empty text="No bookings on file yet." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(reservations ?? []).map((r) => {
            const balance = Number(r.total_amount) - Number(r.paid_amount);
            return (
              <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-start justify-between">
                  <div className="font-mono text-xs text-slate-500">{r.reference}</div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] capitalize ${resBadge[r.status] ?? "bg-slate-200 text-slate-600"}`}>
                    {r.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-sm font-medium">
                  <CalendarDays size={14} className="text-slate-400" />
                  {r.check_in_date} → {r.check_out_date}
                </div>
                <div className="mt-1 text-xs text-slate-500">{r.adults} adult{r.adults !== 1 ? "s" : ""}{r.children ? `, ${r.children} child${r.children !== 1 ? "ren" : ""}` : ""}</div>
                {r.special_requests && <div className="mt-2 rounded-lg bg-slate-50 px-2 py-1.5 text-xs text-slate-500 dark:bg-slate-800">“{r.special_requests}”</div>}
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-sm dark:border-slate-800">
                  <span className="text-slate-500">Total {money(r.total_amount)}</span>
                  <span className={balance > 0.005 ? "font-medium text-amber-600" : "font-medium text-emerald-600"}>
                    {balance > 0.005 ? `${money(balance)} due` : "Settled"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---- Folio ------------------------------------------------------------------
function FolioSection({ guestId, guestEmail }: { guestId: string; guestEmail: string | null }) {
  const { data: invoices, isLoading } = useMyInvoices(guestId);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payErr, setPayErr] = useState<string | null>(null);
  const outstanding = (invoices ?? []).reduce((a, i) => a + Math.max(0, Number(i.total) - Number(i.amount_paid)), 0);

  async function payInvoice(invoiceId: string) {
    setPayErr(null);
    if (!guestEmail) { setPayErr("We need an email on file to take payment — please contact the front desk."); return; }
    setPayingId(invoiceId);
    try {
      const { data, error } = await supabase.functions.invoke("pay", {
        body: { action: "init", invoice_id: invoiceId, email: guestEmail, callback_url: window.location.origin + window.location.pathname },
      });
      if (error) throw new Error("unavailable");
      if (data?.error) throw new Error(data.error);
      if (data?.authorization_url) {
        window.location.href = data.authorization_url as string; // off to Paystack checkout
      } else {
        throw new Error("Could not start payment.");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setPayErr(msg === "unavailable" ? "Online payment isn't available right now — please pay at the front desk." : (msg || "Could not start payment."));
      setPayingId(null);
    }
  }

  return (
    <section className="space-y-3">
      <SectionHeader icon={<Receipt size={18} />} title="My folio" right={outstanding > 0.005 ? <span className="text-sm font-medium text-amber-600">{money(outstanding)} outstanding</span> : <span className="text-sm text-emerald-600">All settled</span>} />
      {isLoading ? (
        <Skeleton />
      ) : (invoices ?? []).length === 0 ? (
        <Empty text="No invoices yet." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 font-medium">Invoice</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
                <th className="px-4 py-3 text-right font-medium">Balance</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(invoices ?? []).map((i) => {
                const bal = Number(i.total) - Number(i.amount_paid);
                return (
                  <tr key={i.id}>
                    <td className="px-4 py-3 font-mono text-xs">{i.invoice_number}</td>
                    <td className="px-4 py-3 text-slate-500">{i.issue_date}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{money(i.total)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{bal > 0.005 ? money(bal) : "—"}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs capitalize ${invBadge[i.status] ?? "bg-slate-200 text-slate-600"}`}>{i.status}</span></td>
                    <td className="px-4 py-3 text-right">
                      {bal > 0.005 && (
                        <button
                          onClick={() => payInvoice(i.id)}
                          disabled={payingId === i.id}
                          className="rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-brand-fg hover:opacity-90 disabled:opacity-50"
                        >
                          {payingId === i.id ? "Redirecting…" : "Pay now"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {payErr && <p className="text-sm text-amber-600">{payErr}</p>}
      <p className="text-xs text-slate-400">Secure online payment is handled by our payment provider. You can also settle at the front desk.</p>
    </section>
  );
}

// ---- Feedback ---------------------------------------------------------------
function FeedbackSection({ guestId, organizationId }: { guestId: string; organizationId: string }) {
  const { data: reservations } = useMyReservations(guestId);
  const leave = useLeaveFeedback(guestId);
  const [resId, setResId] = useState("");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    const res = (reservations ?? []).find((r) => r.id === resId);
    if (!res) return setErr("Please choose which stay you're reviewing.");
    if (rating < 1) return setErr("Please give a star rating.");
    try {
      await leave.mutateAsync({
        organization_id: organizationId,
        property_id: (res as MyReservation).property_id,
        reservation_id: res.id,
        rating,
        comment: comment.trim() || undefined,
      });
      setDone(true);
      setRating(0); setComment(""); setResId("");
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not submit feedback."); }
  }

  const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  return (
    <section className="space-y-3">
      <SectionHeader icon={<MessageSquare size={18} />} title="Share your experience" />
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        {done ? (
          <div className="py-4 text-center">
            <Star className="mx-auto mb-2 fill-amber-400 text-amber-400" size={28} />
            <p className="font-medium">Thank you for your feedback!</p>
            <button onClick={() => setDone(false)} className="mt-3 text-sm text-brand hover:underline">Leave another review</button>
          </div>
        ) : (
          <>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-500">Which stay?</span>
              <select className={input} value={resId} onChange={(e) => setResId(e.target.value)}>
                <option value="">Select a booking…</option>
                {(reservations ?? []).map((r) => (
                  <option key={r.id} value={r.id}>{r.reference} · {r.check_in_date}</option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <span className="text-xs font-medium text-slate-500">Your rating</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onMouseEnter={() => setHover(n)}
                    onMouseLeave={() => setHover(0)}
                    onClick={() => setRating(n)}
                    aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  >
                    <Star size={28} className={(hover || rating) >= n ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600"} />
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-500">Comments (optional)</span>
              <textarea className={input} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell us about your stay…" />
            </label>

            {err && <p className="text-sm text-rose-600">{err}</p>}
            <div className="flex justify-end">
              <button onClick={submit} disabled={leave.isPending} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
                {leave.isPending ? "Submitting…" : "Submit feedback"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

// ---- Shared bits ------------------------------------------------------------
function SectionHeader({ icon, title, right }: { icon: ReactNode; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
        <span className="text-brand">{icon}</span>{title}
      </h2>
      {right}
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900">{text}</div>;
}
function Skeleton() {
  return <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />;
}
