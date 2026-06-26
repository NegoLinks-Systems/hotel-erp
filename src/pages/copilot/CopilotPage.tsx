import { useRef, useState, useEffect } from "react";
import { ai } from "@/lib/ai/client";
import { AI_BRAND } from "@/lib/ai/branding";
import { useDashboardMetrics } from "@/hooks/useReservations";
import { useFinanceSummary } from "@/hooks/useFinance";
import { useAuth } from "@/contexts/AuthContext";
import { BrainCircuit, SendHorizonal, Sparkles, AlertCircle } from "lucide-react";

interface Msg { role: "user" | "assistant"; content: string }

const money = (n: number) => "₦" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

// Suggested openers — phrased as things a GM would actually ask.
const SUGGESTIONS = [
  "How is the property performing today?",
  "What should the front desk prioritise this morning?",
  "Draft a warm welcome note for an arriving VIP guest.",
  "Summarise our outstanding balances and what to chase first.",
];

export function CopilotPage({ propertyId }: { propertyId: string | null }) {
  const { profile } = useAuth();
  const { data: metrics } = useDashboardMetrics(propertyId ?? "");
  const { data: finance } = useFinanceSummary(propertyId ?? "");

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  // A compact live snapshot the engine can reason over. Built entirely from
  // data the user is already allowed to see (RLS-scoped to their org).
  function buildContext(): string {
    const lines: string[] = [];
    if (metrics) {
      lines.push(
        `Occupancy: ${metrics.occupancyRate}% (${metrics.occupiedRooms}/${metrics.totalRooms} rooms, ${metrics.availableRooms} available).`,
        `In-house guests: ${metrics.checkedInGuests}. Arrivals due today: ${metrics.arrivalsToday}.`,
        `Revenue today: ${money(metrics.revenueToday)}. Month to date: ${money(metrics.revenueMonth)}.`
      );
    }
    if (finance) {
      lines.push(`Outstanding receivables: ${money(finance.outstanding)} across ${finance.invoicedCount} invoices, ${finance.overdueCount} overdue.`);
    }
    return lines.join("\n");
  }

  const systemPrompt =
    `You are ${AI_BRAND.copilot}, the executive assistant for a hotel management platform. ` +
    `Be concise, practical, and operational — you are speaking to hotel managers and front-office staff. ` +
    `Use the live snapshot below when relevant; if the user asks for figures not in it, say what you'd need rather than inventing numbers. ` +
    `When asked to draft guest-facing text, keep it warm and professional.\n\n` +
    `LIVE SNAPSHOT:\n${buildContext() || "(no live data available)"}`;

  async function send(text: string) {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setError(null);
    setInput("");
    setMessages((m) => [...m, { role: "user", content: prompt }]);
    setBusy(true);
    try {
      const res = await ai.copilot(prompt, systemPrompt);
      setMessages((m) => [...m, { role: "assistant", content: res.content }]);
    } catch (e) {
      // Branded, provider-agnostic failure. Most common cause in a fresh deploy
      // is that a super admin hasn't configured the engine yet.
      setError(
        e instanceof Error && /unavailable|not configured|quota/i.test(e.message)
          ? e.message
          : `${AI_BRAND.engine} is not available right now. If this persists, ask your administrator to check the AI Settings.`
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-3xl flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 pb-4">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-brand-fg">
          <BrainCircuit size={20} />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{AI_BRAND.copilot}</h1>
          <p className="text-xs text-slate-500">Powered by {AI_BRAND.engine}</p>
        </div>
      </div>

      {/* Conversation */}
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        {messages.length === 0 && !busy && (
          <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand/10 text-brand">
              <Sparkles size={24} />
            </div>
            <div className="max-w-sm">
              <p className="font-medium">{AI_BRAND.askCta}</p>
              <p className="mt-1 text-sm text-slate-500">
                Ask about today's operations, draft guest messages, or get a read on the numbers — grounded in your live property data.
              </p>
            </div>
            <div className="grid w-full max-w-lg gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm text-slate-600 hover:border-brand hover:text-brand dark:border-slate-700 dark:text-slate-300"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${
                m.role === "user"
                  ? "bg-brand text-brand-fg"
                  : "border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}

        {busy && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
              <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => { e.preventDefault(); send(input); }}
        className="mt-3 flex items-end gap-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); }
          }}
          rows={1}
          placeholder={`Message ${AI_BRAND.copilot}…`}
          className="max-h-40 flex-1 resize-none rounded-xl border border-slate-300 bg-transparent px-4 py-3 text-sm outline-none focus:border-brand dark:border-slate-700"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-brand-fg hover:opacity-90 disabled:opacity-40"
          aria-label="Send"
        >
          <SendHorizonal size={18} />
        </button>
      </form>
      <p className="mt-2 text-center text-[11px] text-slate-400">
        {AI_BRAND.copilot} can make mistakes. Verify important figures against the relevant module.
        {profile ? "" : ""}
      </p>
    </div>
  );
}
