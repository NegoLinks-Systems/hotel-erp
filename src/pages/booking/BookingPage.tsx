import { useState } from "react";
import type { ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Search, ArrowLeft, Sparkles, Check, CalendarDays, Users } from "lucide-react";

// ---- Types returned by the `book` edge function ----------------------------
interface RoomTypeResult {
  room_type_id: string;
  name: string;
  description: string | null;
  max_occupancy: number;
  available_count: number;
  nightly_rate: number;
  nights: number;
  total: number;
}
interface SearchResult {
  property: { id: string; name: string; currency: string };
  check_in: string; check_out: string; nights: number; adults: number;
  room_types: RoomTypeResult[];
}
interface BookingConfirmation {
  reference: string; room_type: string; check_in: string; check_out: string; nights: number; total: number; currency: string;
}

const money = (n: number, c = "NGN") =>
  (c === "NGN" ? "₦" : c + " ") + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

// Read ?p=<propertyId> or ?org=<slug> from the public URL.
function readTarget(): { property_id?: string; org_slug?: string } {
  const p = new URLSearchParams(window.location.search);
  const property_id = p.get("p") || p.get("property") || undefined;
  const org_slug = p.get("org") || undefined;
  return { property_id: property_id ?? undefined, org_slug };
}

export function BookingPage() {
  const target = readTarget();
  const [step, setStep] = useState<"search" | "results" | "guest" | "done">("search");
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResult | null>(null);
  const [picked, setPicked] = useState<RoomTypeResult | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);

  const [guest, setGuest] = useState({ full_name: "", email: "", phone: "" });

  const hasTarget = !!(target.property_id || target.org_slug);

  async function callBook(payload: Record<string, unknown>) {
    const { data, error } = await supabase.functions.invoke("book", { body: { ...target, ...payload } });
    if (error) throw new Error("unavailable");
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function runSearch() {
    setError(null); setLoading(true);
    try {
      const data = (await callBook({ action: "search", check_in: checkIn, check_out: checkOut, adults })) as SearchResult;
      setResults(data);
      setStep("results");
    } catch (e) {
      setError(friendly(e));
    } finally { setLoading(false); }
  }

  async function confirmBooking() {
    if (!picked) return;
    setError(null);
    if (!guest.full_name.trim() || !guest.email.trim()) { setError("Please enter your name and email."); return; }
    setLoading(true);
    try {
      const data = (await callBook({
        action: "book",
        check_in: checkIn, check_out: checkOut, adults, children,
        room_type_id: picked.room_type_id,
        guest,
      })) as BookingConfirmation;
      setConfirmation(data);
      setStep("done");
    } catch (e) {
      setError(friendly(e));
    } finally { setLoading(false); }
  }

  const currency = results?.property.currency ?? "NGN";

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-primary)" }}>
      <header style={{ background: "rgba(14,14,28,0.9)", backdropFilter: "blur(10px)", borderBottom: "1px solid var(--bg-border)" }}>
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl font-black text-sm"
            style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>N</div>
          <div>
            <div className="text-sm font-bold leading-tight"
              style={{ background: "linear-gradient(135deg,#D4AF37,#F0D060)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              {results?.property.name ?? "Book your stay"}
            </div>
            <div className="text-xs leading-tight" style={{ color: "var(--text-muted)" }}>Secure online booking · NegoLinks Hotel ERP</div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        {!hasTarget ? (
          <Notice>
            This booking link is missing its property reference. The correct link looks like{" "}
            <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">/book?p=&lt;property-id&gt;</code>.
          </Notice>
        ) : (
          <>
            <Steps step={step} />

            {step === "search" && (
              <Panel title="When would you like to stay?">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DateField label="Check-in" icon={<CalendarDays size={15} />} value={checkIn} min={today} onChange={(v) => { setCheckIn(v); if (checkOut <= v) setCheckOut(new Date(Date.parse(v) + 86400000).toISOString().slice(0, 10)); }} />
                  <DateField label="Check-out" icon={<CalendarDays size={15} />} value={checkOut} min={checkIn} onChange={setCheckOut} />
                  <NumField label="Adults" icon={<Users size={15} />} value={adults} min={1} onChange={setAdults} />
                  <NumField label="Children" icon={<Users size={15} />} value={children} min={0} onChange={setChildren} />
                </div>
                {error && <ErrorLine text={error} />}
                <button onClick={runSearch} disabled={loading} className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50">
                  {loading ? <Loader2 className="animate-spin" size={16} /> : <Search size={16} />}
                  {loading ? "Searching…" : "Search availability"}
                </button>
              </Panel>
            )}

            {step === "results" && results && (
              <div className="space-y-4">
                <BackButton onClick={() => setStep("search")} label={`${results.check_in} → ${results.check_out} · ${results.nights} night${results.nights !== 1 ? "s" : ""} · ${results.adults} adult${results.adults !== 1 ? "s" : ""}`} />
                {results.room_types.length === 0 ? (
                  <Notice>No rooms are available for those dates. Try adjusting your stay.</Notice>
                ) : (
                  <div className="space-y-3">
                    {results.room_types.map((rt) => (
                      <div key={rt.room_type_id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="font-semibold">{rt.name}</div>
                          {rt.description && <div className="mt-0.5 text-sm text-slate-500">{rt.description}</div>}
                          <div className="mt-1 text-xs text-slate-400">Sleeps {rt.max_occupancy} · {rt.available_count} left</div>
                        </div>
                        <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                          <div className="text-right">
                            <div className="font-semibold">{money(rt.nightly_rate, currency)}<span className="text-xs font-normal text-slate-400"> / night</span></div>
                            <div className="text-xs text-slate-500">{money(rt.total, currency)} total</div>
                          </div>
                          <button onClick={() => { setPicked(rt); setStep("guest"); setError(null); }} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg hover:opacity-90">Book</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step === "guest" && picked && (
              <div className="space-y-4">
                <BackButton onClick={() => setStep("results")} label="Back to rooms" />
                <Panel title="Your details">
                  <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
                    <div className="font-medium">{picked.name}</div>
                    <div className="text-slate-500">{checkIn} → {checkOut} · {picked.nights} night{picked.nights !== 1 ? "s" : ""} · {money(picked.total, currency)} total</div>
                  </div>
                  <TextField label="Full name" value={guest.full_name} onChange={(v) => setGuest({ ...guest, full_name: v })} />
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <TextField label="Email" type="email" value={guest.email} onChange={(v) => setGuest({ ...guest, email: v })} />
                    <TextField label="Phone (optional)" value={guest.phone} onChange={(v) => setGuest({ ...guest, phone: v })} />
                  </div>
                  {error && <ErrorLine text={error} />}
                  <button onClick={confirmBooking} disabled={loading} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-brand-fg hover:opacity-90 disabled:opacity-50">
                    {loading ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                    {loading ? "Confirming…" : `Confirm booking · ${money(picked.total, currency)}`}
                  </button>
                  <p className="text-center text-[11px] text-slate-400">You'll pay at the property. No card required to reserve.</p>
                </Panel>
              </div>
            )}

            {step === "done" && confirmation && (
              <Panel title="">
                <div className="py-4 text-center">
                  <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950">
                    <Check size={28} />
                  </div>
                  <h2 className="text-lg font-semibold">Booking confirmed</h2>
                  <p className="mt-1 text-sm text-slate-500">A confirmation has been recorded under your reference.</p>
                  <div className="mx-auto mt-4 max-w-xs space-y-2 rounded-xl border border-slate-200 p-4 text-left text-sm dark:border-slate-800">
                    <Row k="Reference" v={<span className="font-mono font-semibold">{confirmation.reference}</span>} />
                    <Row k="Room" v={confirmation.room_type} />
                    <Row k="Dates" v={`${confirmation.check_in} → ${confirmation.check_out}`} />
                    <Row k="Nights" v={String(confirmation.nights)} />
                    <Row k="Total" v={money(confirmation.total, confirmation.currency)} />
                  </div>
                  <button onClick={() => { setStep("search"); setResults(null); setPicked(null); setConfirmation(null); setGuest({ full_name: "", email: "", phone: "" }); }} className="mt-5 text-sm text-brand hover:underline">
                    Make another booking
                  </button>
                </div>
              </Panel>
            )}
          </>
        )}

        <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
          <Sparkles size={12} /> Powered by NegoLinks
        </p>
      </main>
    </div>
  );
}

// Distinguish "engine not deployed/reachable" from a real validation message.
function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : "";
  if (msg === "unavailable" || /Failed to fetch|NetworkError/i.test(msg)) {
    return "Online booking isn't available right now. Please contact the property directly to reserve.";
  }
  return msg || "Something went wrong. Please try again.";
}

// ---- Small presentational pieces -------------------------------------------
function Steps({ step }: { step: string }) {
  const order = ["search", "results", "guest", "done"];
  const idx = order.indexOf(step);
  const labels = ["Dates", "Rooms", "Details", "Done"];
  return (
    <div className="mb-5 flex items-center justify-center gap-2">
      {labels.map((l, i) => (
        <div key={l} className="flex items-center gap-2">
          <div className={`flex items-center gap-1.5 text-xs ${i <= idx ? "text-brand" : "text-slate-400"}`}>
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold ${i < idx ? "bg-brand text-brand-fg" : i === idx ? "border-2 border-brand" : "border border-slate-300 dark:border-slate-700"}`}>{i + 1}</span>
            <span className="hidden sm:inline">{l}</span>
          </div>
          {i < labels.length - 1 && <span className={`h-px w-6 ${i < idx ? "bg-brand" : "bg-slate-300 dark:bg-slate-700"}`} />}
        </div>
      ))}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {title && <h1 className="text-lg font-semibold tracking-tight">{title}</h1>}
      {children}
    </div>
  );
}

const baseInput = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2.5 text-sm outline-none focus:border-brand dark:border-slate-700";

function DateField({ label, icon, value, min, onChange }: { label: string; icon: ReactNode; value: string; min: string; onChange: (v: string) => void }) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">{icon}{label}</span>
      <input type="date" className={baseInput} value={value} min={min} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function NumField({ label, icon, value, min, onChange }: { label: string; icon: ReactNode; value: number; min: number; onChange: (v: number) => void }) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">{icon}{label}</span>
      <input type="number" className={baseInput} value={value} min={min} onChange={(e) => onChange(Math.max(min, Number(e.target.value)))} />
    </label>
  );
}
function TextField({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <input type={type} className={baseInput} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand">
      <ArrowLeft size={15} /> {label}
    </button>
  );
}
function Notice({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">{children}</div>;
}
function ErrorLine({ text }: { text: string }) {
  return <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">{text}</p>;
}
function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex items-center justify-between"><span className="text-slate-500">{k}</span><span>{v}</span></div>;
}
