import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "At least 6 characters"),
});
type FormData = z.infer<typeof schema>;

// ── Decorative champagne-gold concentric rings for the hero ──
function GoldRings() {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
      {[320, 420, 520, 620, 720].map((size, i) => (
        <div key={size} className="absolute rounded-full border border-[rgba(212,175,55,0.08)]"
          style={{ width: size, height: size, animationDelay: `${i * 0.4}s` }} />
      ))}
      {/* centre glow */}
      <div className="absolute w-48 h-48 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(212,175,55,0.18) 0%, transparent 70%)" }} />
    </div>
  );
}

export function LoginPage() {
  const { signIn } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(values: FormData) {
    setServerError(null);
    try {
      await signIn(values.email, values.password);
    } catch (e) {
      setServerError((e as Error).message || "Sign in failed. Check your credentials.");
    }
  }

  const inputCls = [
    "w-full rounded-xl px-4 py-3 text-sm text-white placeholder-[#5A5A78]",
    "bg-[#080810] border border-[rgba(212,175,55,0.2)]",
    "outline-none transition",
    "focus:border-[#D4AF37] focus:shadow-[0_0_0_3px_rgba(212,175,55,0.12)]",
  ].join(" ");

  return (
    <div className="flex min-h-full" style={{ background: "var(--bg-primary)" }}>

      {/* ── LEFT — hero panel ── */}
      <div className="relative hidden lg:flex lg:w-[55%] flex-col items-center justify-center overflow-hidden"
        style={{ background: "linear-gradient(135deg, #080810 0%, #0E0E1C 50%, #0a0a18 100%)" }}>
        <GoldRings />

        {/* floating champagne label top-left */}
        <div className="absolute top-8 left-8 flex items-center gap-2.5">
          {/* Gold infinity emblem placeholder — replace with real logo asset */}
          <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg font-black"
            style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>N</div>
          <div>
            <div className="text-xs font-bold tracking-widest uppercase"
              style={{ background: "linear-gradient(135deg,#D4AF37,#F0D060)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              NegoLinks
            </div>
            <div className="text-[10px] text-[#5A5A78] tracking-wide">Enterprise Suite</div>
          </div>
        </div>

        {/* centre hero text */}
        <div className="relative z-10 max-w-sm text-center px-8">
          {/* hotel icon */}
          <div className="mx-auto mb-6 w-20 h-20 rounded-2xl flex items-center justify-center text-4xl"
            style={{ background: "var(--accent-glow)", border: "1px solid var(--accent-border)", boxShadow: "0 0 40px rgba(212,175,55,0.15)" }}>
            🏨
          </div>
          <h1 className="text-4xl font-black leading-tight mb-3"
            style={{ background: "linear-gradient(135deg, #F0D060, #D4AF37, #A8860A)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Hotel & Hospitality ERP
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            The complete operating platform for modern hotel management. Reservations, rooms, guests, finance, and AI intelligence — unified in one elegant system.
          </p>

          {/* feature pills */}
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {["Multi-property", "AI Copilot", "Online Booking", "Guest Portal", "POS"].map((f) => (
              <span key={f} className="rounded-full px-3 py-1 text-xs font-medium"
                style={{ background: "var(--accent-glow)", border: "1px solid var(--accent-border)", color: "var(--accent-light)" }}>
                {f}
              </span>
            ))}
          </div>
        </div>

        {/* bottom footer */}
        <div className="absolute bottom-6 text-[11px]" style={{ color: "var(--text-muted)" }}>
          Powered by NegoLinks Enterprise Suite
        </div>
      </div>

      {/* ── RIGHT — login card ── */}
      <div className="flex flex-1 items-center justify-center px-6 py-12"
        style={{ background: "linear-gradient(160deg, #0E0E1C 0%, #080810 100%)" }}>
        <div className="w-full max-w-sm">

          {/* Mobile-only logo */}
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center font-black text-lg"
              style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>N</div>
            <div>
              <div className="text-sm font-bold"
                style={{ background: "linear-gradient(135deg,#D4AF37,#F0D060)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                NegoLinks
              </div>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>Hotel & Hospitality ERP</div>
            </div>
          </div>

          {/* Card */}
          <div className="rounded-2xl p-8" style={{
            background: "rgba(19,19,37,0.90)",
            backdropFilter: "blur(24px)",
            border: "1px solid var(--accent-border)",
            boxShadow: "0 8px 40px rgba(0,0,0,0.5), inset 0 1px 0 rgba(212,175,55,0.1)",
          }}>
            {/* header */}
            <div className="mb-7">
              <div className="text-xs font-bold tracking-widest uppercase mb-1"
                style={{ background: "linear-gradient(135deg,#D4AF37,#F0D060)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                NegoLinks
              </div>
              <h2 className="text-2xl font-black text-white leading-tight">Welcome back</h2>
              <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
                Sign in to your Hotel ERP account
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-secondary)" }}>Email address</label>
                <input {...register("email")} type="email" autoComplete="email"
                  placeholder="you@yourhotel.com" className={inputCls} />
                {formState.errors.email && (
                  <p className="mt-1 text-xs" style={{ color: "#EF4444" }}>{formState.errors.email.message}</p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-secondary)" }}>Password</label>
                <input {...register("password")} type="password" autoComplete="current-password"
                  placeholder="••••••••" className={inputCls} />
                {formState.errors.password && (
                  <p className="mt-1 text-xs" style={{ color: "#EF4444" }}>{formState.errors.password.message}</p>
                )}
              </div>

              {serverError && (
                <div className="rounded-xl px-4 py-3 text-sm" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", color: "#FCA5A5" }}>
                  {serverError}
                </div>
              )}

              <button type="submit" disabled={formState.isSubmitting}
                className="relative w-full rounded-xl py-3 text-sm font-bold tracking-wide transition-all duration-200 disabled:opacity-50"
                style={{
                  background: "linear-gradient(135deg, #D4AF37, #A8860A)",
                  color: "#080810",
                  boxShadow: "0 4px 20px rgba(212,175,55,0.3)",
                }}>
                {formState.isSubmitting ? "Signing in…" : "Sign In"}
              </button>
            </form>

            <p className="mt-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              Accounts are provisioned by your hotel administrator.
            </p>
          </div>

          {/* footer */}
          <p className="mt-6 text-center text-[11px]" style={{ color: "var(--text-muted)" }}>
            © {new Date().getFullYear()} Nego Links Systems Ltd · All rights reserved
          </p>
        </div>
      </div>
    </div>
  );
}
