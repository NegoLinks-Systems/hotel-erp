import { useEffect, useState } from "react";
import {
  useAiSettings, useUpsertAiSettings, useAiUsageSummary,
  AI_PROVIDERS, type AiProvider,
} from "@/hooks/useAi";
import { AI_BRAND } from "@/lib/ai/branding";
import { useAuth } from "@/contexts/AuthContext";
import { ShieldCheck, KeyRound, Activity, Lock } from "lucide-react";

const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

export function AiSettingsPage() {
  const { roles, organizationId } = useAuth();
  const isSuperAdmin = roles.includes("super_admin");

  const { data: settings, isLoading } = useAiSettings(isSuperAdmin);
  const { data: usage } = useAiUsageSummary(isSuperAdmin);
  const save = useUpsertAiSettings();

  const [provider, setProvider] = useState<AiProvider>("anthropic");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [quota, setQuota] = useState("1000");
  const [enabled, setEnabled] = useState(true);
  const [apiKey, setApiKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Hydrate the form once settings load. The key is never read back into state.
  useEffect(() => {
    if (settings) {
      setProvider(settings.provider);
      setModel(settings.model ?? "");
      setBaseUrl(settings.base_url ?? "");
      setQuota(String(settings.monthly_quota));
      setEnabled(settings.is_enabled);
    }
  }, [settings]);

  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 p-8 text-center dark:border-slate-800">
        <Lock className="mx-auto mb-3 text-slate-400" size={28} />
        <h1 className="text-lg font-semibold">Restricted</h1>
        <p className="mt-1 text-sm text-slate-500">
          AI engine configuration is available to organisation super admins only.
        </p>
      </div>
    );
  }

  const hasKey = Boolean(settings?.api_key_encrypted);
  const usedPct = settings ? Math.min(100, Math.round(((usage?.total ?? 0) / Math.max(1, settings.monthly_quota)) * 100)) : 0;

  async function submit() {
    setErr(null);
    setSaved(false);
    if (provider === "custom" && !baseUrl.trim()) {
      return setErr("A base URL is required for a custom provider.");
    }
    if (!hasKey && !apiKey.trim()) {
      return setErr("An API key is required to enable the engine.");
    }
    try {
      await save.mutateAsync({
        organization_id: organizationId ?? "",
        provider,
        model: model.trim() || undefined,
        base_url: baseUrl.trim() || undefined,
        is_enabled: enabled,
        monthly_quota: Number(quota) || 0,
        api_key: apiKey.trim() || undefined,
      });
      setApiKey("");
      setSaved(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save settings.");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-brand-fg">
          <ShieldCheck size={20} />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{AI_BRAND.biCenter} — Engine</h1>
          <p className="text-xs text-slate-500">Configure the intelligence provider that powers every AI feature.</p>
        </div>
      </div>

      {/* Explainer: reinforces the white-label boundary */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        These settings are visible to super admins only. Standard users see every AI feature branded purely as
        <span className="font-medium"> {AI_BRAND.engine}</span> — the provider and key configured here are never exposed
        in the {AI_BRAND.copilot}, generated documents, or anywhere else in the app.
      </div>

      {isLoading ? (
        <div className="py-10 text-center text-slate-400">Loading settings…</div>
      ) : (
        <>
          {/* Engine config */}
          <section className="space-y-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Provider</h2>
              <label className="flex items-center gap-2 text-sm">
                <span className="text-slate-500">Enabled</span>
                <button
                  type="button"
                  onClick={() => setEnabled((v) => !v)}
                  className={`relative h-6 w-11 rounded-full transition ${enabled ? "bg-brand" : "bg-slate-300 dark:bg-slate-700"}`}
                  aria-pressed={enabled}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${enabled ? "left-[22px]" : "left-0.5"}`} />
                </button>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500">Provider</span>
                <select className={`${input} capitalize`} value={provider} onChange={(e) => setProvider(e.target.value as AiProvider)}>
                  {AI_PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500">Model</span>
                <input className={input} value={model} onChange={(e) => setModel(e.target.value)} placeholder="Provider's model identifier" />
              </label>
            </div>

            {provider === "custom" && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500">Base URL</span>
                <input className={input} value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.your-provider.com/v1" />
              </label>
            )}

            {/* API key — write-only */}
            <label className="block space-y-1">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <KeyRound size={13} /> API key
              </span>
              <input
                type="password"
                className={input}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={hasKey ? "•••••••••• (a key is on file — type to replace)" : "Paste the provider API key"}
                autoComplete="off"
              />
              <span className="text-[11px] text-slate-400">
                Stored server-side and used only by the generation function. It is never returned to the browser or shown to users.
              </span>
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-500">Monthly request quota</span>
                <input className={input} inputMode="numeric" value={quota} onChange={(e) => setQuota(e.target.value)} />
              </label>
            </div>

            {err && <p className="text-sm text-rose-600">{err}</p>}
            {saved && <p className="text-sm text-emerald-600">Settings saved. The engine will use them on the next request.</p>}

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-400">
                {hasKey ? "Key configured" : "No key on file"} · Engine {enabled ? "enabled" : "disabled"}
              </span>
              <button
                onClick={submit}
                disabled={save.isPending}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50"
              >
                {save.isPending ? "Saving…" : "Save settings"}
              </button>
            </div>
          </section>

          {/* Usage meter */}
          <section className="space-y-3 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Activity size={16} className="text-brand" />
              <h2 className="font-medium">This month's usage</h2>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">{usage?.total ?? 0} of {settings?.monthly_quota ?? 0} requests</span>
                <span className="tabular-nums text-slate-500">{usedPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className={`h-full rounded-full ${usedPct >= 90 ? "bg-rose-500" : "bg-brand"}`} style={{ width: `${usedPct}%` }} />
              </div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-500">
              {Object.entries(usage?.byFeature ?? {}).map(([f, n]) => (
                <span key={f} className="capitalize">{f}: <span className="tabular-nums text-slate-700 dark:text-slate-200">{n}</span></span>
              ))}
              {(usage?.failures ?? 0) > 0 && (
                <span className="text-rose-600">failures: <span className="tabular-nums">{usage?.failures}</span></span>
              )}
              {(usage?.total ?? 0) === 0 && <span className="text-slate-400">No usage recorded yet this month.</span>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
