import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { BedDouble } from "lucide-react";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(6, "At least 6 characters"),
});
type FormData = z.infer<typeof schema>;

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

  return (
    <div className="grid min-h-full place-items-center bg-slate-950 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-800 bg-slate-900 p-8">
        <div className="mb-6 flex items-center gap-2 text-lg font-semibold text-white">
          <BedDouble className="text-brand" /> Hospitality ERP
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm text-slate-300">Email</label>
            <input
              {...register("email")}
              type="email"
              autoComplete="email"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-brand"
            />
            {formState.errors.email && (
              <p className="mt-1 text-xs text-rose-400">{formState.errors.email.message}</p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-sm text-slate-300">Password</label>
            <input
              {...register("password")}
              type="password"
              autoComplete="current-password"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-brand"
            />
            {formState.errors.password && (
              <p className="mt-1 text-xs text-rose-400">{formState.errors.password.message}</p>
            )}
          </div>
          {serverError && <p className="text-sm text-rose-400">{serverError}</p>}
          <button
            type="submit"
            disabled={formState.isSubmitting}
            className="w-full rounded-lg bg-brand py-2.5 font-medium text-brand-fg transition hover:opacity-90 disabled:opacity-50"
          >
            {formState.isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
