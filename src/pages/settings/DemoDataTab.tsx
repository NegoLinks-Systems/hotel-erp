import { useState } from "react";
import { useDemoStatus, useLoadDemo, useDeleteDemo, useReloadDemo, type DemoScenario } from "@/hooks/useDemo";
import { Database, Play, Trash2, RefreshCw, AlertTriangle, CheckCircle2, Zap } from "lucide-react";

const SCENARIOS: { id: DemoScenario; label: string; desc: string }[] = [
  { id: "small",  label: "Small Business",  desc: "Lightweight — ~40 guests, quick to load" },
  { id: "medium", label: "Medium Business", desc: "Mid-scale — ~120 guests across all modules" },
  { id: "large",  label: "Large Business",  desc: "Full resort — ~300 guests, rich dataset" },
];

export function DemoDataTab({ propertyId }: { propertyId: string }) {
  const { data: demoCount = 0, isLoading } = useDemoStatus(propertyId, true);
  const load = useLoadDemo(propertyId);
  const del = useDeleteDemo(propertyId);
  const reload = useReloadDemo(propertyId);

  const [scenario, setScenario] = useState<DemoScenario>("medium");
  const [confirm, setConfirm] = useState<null | "load" | "delete" | "reload">(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const active = demoCount > 0;
  const busy = load.isPending || del.isPending || reload.isPending;

  async function run(kind: "load" | "delete" | "reload") {
    setConfirm(null); setMsg(null); setErr(null);
    try {
      if (kind === "load")   { await load.mutateAsync(scenario);   setMsg("Demo data loaded across all modules."); }
      if (kind === "delete") { await del.mutateAsync();            setMsg("Demo data removed. Your real data is untouched."); }
      if (kind === "reload") { await reload.mutateAsync(scenario); setMsg("Fresh demo data generated."); }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Header card */}
      <div className="rounded-2xl border p-5" style={{ borderColor: "var(--bg-border)", background: "var(--bg-card)" }}>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: "var(--accent-glow)", color: "var(--accent-primary)" }}>
            <Database size={20} />
          </div>
          <div>
            <h2 className="font-semibold" style={{ color: "var(--text-primary)" }}>Demo Data Management</h2>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              For demonstrations, training, and evaluation. Demo records are tagged separately and can be removed anytime without affecting real data.
            </p>
          </div>
        </div>

        {/* Status */}
        <div className="mt-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm"
          style={{ background: active ? "var(--accent-glow)" : "rgba(255,255,255,0.03)", border: `1px solid ${active ? "var(--accent-border)" : "var(--bg-border)"}` }}>
          {active ? <Zap size={16} style={{ color: "var(--accent-primary)" }} /> : <CheckCircle2 size={16} style={{ color: "var(--text-muted)" }} />}
          <span style={{ color: active ? "var(--accent-light)" : "var(--text-secondary)" }}>
            {isLoading ? "Checking demo status…" : active
              ? `Demo mode active — ${demoCount} demo guests plus linked reservations, invoices, staff & more.`
              : "No demo data loaded. Your workspace shows only real data."}
          </span>
        </div>
      </div>

      {/* Scenario picker */}
      <div className="rounded-2xl border p-5" style={{ borderColor: "var(--bg-border)", background: "var(--bg-card)" }}>
        <h3 className="mb-3 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Demo scenario</h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {SCENARIOS.map((s) => (
            <button key={s.id} onClick={() => setScenario(s.id)} disabled={busy}
              className="rounded-xl border p-3 text-left transition"
              style={{
                borderColor: scenario === s.id ? "var(--accent-primary)" : "var(--bg-border)",
                background: scenario === s.id ? "var(--accent-glow)" : "transparent",
              }}>
              <div className="text-sm font-medium" style={{ color: scenario === s.id ? "var(--accent-light)" : "var(--text-primary)" }}>{s.label}</div>
              <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>{s.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3">
        {!active ? (
          <button onClick={() => setConfirm("load")} disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
            style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>
            <Play size={16} /> {load.isPending ? "Loading…" : "Load Demo Data"}
          </button>
        ) : (
          <>
            <button onClick={() => setConfirm("reload")} disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
              style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>
              <RefreshCw size={16} className={reload.isPending ? "animate-spin" : ""} /> {reload.isPending ? "Reloading…" : "Reload Demo Data"}
            </button>
            <button onClick={() => setConfirm("delete")} disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium disabled:opacity-50"
              style={{ borderColor: "rgba(239,68,68,0.4)", color: "#FCA5A5" }}>
              <Trash2 size={16} /> {del.isPending ? "Removing…" : "Delete Demo Data"}
            </button>
          </>
        )}
      </div>

      {msg && <p className="text-sm" style={{ color: "var(--success)" }}>{msg}</p>}
      {err && <p className="text-sm" style={{ color: "var(--danger)" }}>{err}</p>}

      {/* Confirmation dialog */}
      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setConfirm(null)}>
          <div className="w-full max-w-md rounded-2xl border p-6" onClick={(e) => e.stopPropagation()}
            style={{ background: "var(--bg-card)", borderColor: "var(--bg-border)" }}>
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle size={20} style={{ color: confirm === "delete" ? "var(--danger)" : "var(--accent-primary)" }} />
              <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>
                {confirm === "load" ? "Load demo data?" : confirm === "delete" ? "Delete demo data?" : "Reload demo data?"}
              </h3>
            </div>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {confirm === "load" && "Realistic demonstration data will be inserted across all modules. Continue?"}
              {confirm === "delete" && "All demo data will be permanently removed. Real business data will remain untouched. This action cannot be undone."}
              {confirm === "reload" && "The current demo data will be replaced with a fresh, different set. Continue?"}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setConfirm(null)}
                className="rounded-xl border px-4 py-2 text-sm font-medium"
                style={{ borderColor: "var(--bg-border)", color: "var(--text-secondary)" }}>Cancel</button>
              <button onClick={() => run(confirm)}
                className="rounded-xl px-4 py-2 text-sm font-bold"
                style={confirm === "delete"
                  ? { background: "var(--danger)", color: "#fff" }
                  : { background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>
                {confirm === "load" ? "Load Data" : confirm === "delete" ? "Delete" : "Reload"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
