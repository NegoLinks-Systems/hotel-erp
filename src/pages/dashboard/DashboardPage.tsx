import { useDashboardMetrics } from "@/hooks/useReservations";
import { AI_BRAND } from "@/lib/ai/branding";
import {
  BedDouble, Users, CalendarArrowUp, TrendingUp, BrainCircuit,
} from "lucide-react";

const ngn = (n: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(n);

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-500">{label}</span>
        <span className="text-brand">{icon}</span>
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
    </div>
  );
}

export function DashboardPage({ propertyId }: { propertyId: string | null }) {
  const { data, isLoading } = useDashboardMetrics(propertyId ?? "");

  if (!propertyId) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500 dark:border-slate-700">
        No property is linked to your account yet. Create one in Settings → Properties to see live metrics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Executive Dashboard</h1>
        <p className="text-sm text-slate-500">Live operating snapshot</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Stat label="Occupancy" value={isLoading ? "…" : `${data?.occupancyRate ?? 0}%`} icon={<TrendingUp size={18} />} />
        <Stat label="Available Rooms" value={isLoading ? "…" : String(data?.availableRooms ?? 0)} icon={<BedDouble size={18} />} />
        <Stat label="Checked-in Guests" value={isLoading ? "…" : String(data?.checkedInGuests ?? 0)} icon={<Users size={18} />} />
        <Stat label="Arrivals Today" value={isLoading ? "…" : String(data?.arrivalsToday ?? 0)} icon={<CalendarArrowUp size={18} />} />
        <Stat label="Revenue Today" value={isLoading ? "…" : ngn(data?.revenueToday ?? 0)} icon={<TrendingUp size={18} />} />
        <Stat label="Revenue (Month)" value={isLoading ? "…" : ngn(data?.revenueMonth ?? 0)} icon={<TrendingUp size={18} />} />
      </div>

      {/* Branded AI entry point — provider name never appears */}
      <div className="rounded-xl border border-brand/30 bg-brand/5 p-5">
        <div className="flex items-start gap-3">
          <BrainCircuit className="text-brand" />
          <div>
            <h2 className="font-medium">{AI_BRAND.copilot}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {AI_BRAND.askCta} about revenue trends, occupancy forecasts, or to draft
              board-level reports — powered by {AI_BRAND.engine}.
            </p>
            <button className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg hover:opacity-90">
              {AI_BRAND.generateCta}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
