import { type ReactNode, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, CalendarCheck, BedDouble, Users, Receipt, Boxes,
  Wrench, Sparkles, Menu, LogOut, BrainCircuit, DoorOpen, UserCog,
  Settings2, ShieldAlert, SlidersHorizontal, ShoppingCart, BarChart3, X, Zap,
} from "lucide-react";
import { PropertySwitcher } from "@/components/layout/PropertySwitcher";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { useAuth } from "@/contexts/AuthContext";
import { useProperty } from "@/contexts/PropertyContext";
import { useDemoStatus } from "@/hooks/useDemo";
import { AI_BRAND } from "@/lib/ai/branding";
import type { Permission } from "@/lib/rbac";

interface NavItem { to: string; label: string; icon: ReactNode; perm: Permission; adminOnly?: boolean; }

const NAV: NavItem[] = [
  { to: "/dashboard",    label: "Executive Dashboard", icon: <LayoutDashboard size={16} />, perm: "reports:read" },
  { to: "/reservations", label: "Reservations",         icon: <CalendarCheck size={16} />,   perm: "reservations:read" },
  { to: "/frontdesk",    label: "Front Desk",           icon: <DoorOpen size={16} />,        perm: "reservations:read" },
  { to: "/rooms",        label: "Rooms",                icon: <BedDouble size={16} />,       perm: "rooms:read" },
  { to: "/guests",       label: "Guests",               icon: <Users size={16} />,           perm: "guests:read" },
  { to: "/finance",      label: "Finance",              icon: <Receipt size={16} />,         perm: "finance:read" },
  { to: "/pos",          label: "Point of Sale",        icon: <ShoppingCart size={16} />,    perm: "pos:write" },
  { to: "/inventory",    label: "Inventory",            icon: <Boxes size={16} />,           perm: "inventory:read" },
  { to: "/maintenance",  label: "Maintenance",          icon: <Wrench size={16} />,          perm: "maintenance:read" },
  { to: "/housekeeping", label: "Housekeeping",         icon: <Sparkles size={16} />,        perm: "housekeeping:read" },
  { to: "/hr",           label: "Human Resources",      icon: <UserCog size={16} />,         perm: "hr:read" },
  { to: "/security",     label: "Security",             icon: <ShieldAlert size={16} />,     perm: "security:read" },
  { to: "/reports",      label: "Reports",              icon: <BarChart3 size={16} />,       perm: "reports:read" },
  { to: "/copilot",      label: AI_BRAND.copilot,       icon: <BrainCircuit size={16} />,    perm: "ai:read" },
  { to: "/settings",     label: "Settings",             icon: <SlidersHorizontal size={16} />, perm: "settings:read" },
  { to: "/ai-settings",  label: "AI Settings",          icon: <Settings2 size={16} />,       perm: "ai:read", adminOnly: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, roles, can, signOut } = useAuth();
  const { activePropertyId } = useProperty();
  const isSuperAdmin = roles.includes("super_admin");
  const { data: demoCount = 0 } = useDemoStatus(activePropertyId, isSuperAdmin);
  const [open, setOpen] = useState(false);

  const visibleNav = NAV.filter((n) =>
    n.adminOnly ? roles.includes("super_admin") : (can(n.perm) || roles.includes("super_admin"))
  );

  return (
    <div className="flex h-full" style={{ background: "var(--bg-primary)" }}>

      {/* Mobile overlay */}
      {open && (
        <div className="fixed inset-0 z-20 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />
      )}

      {/* ── Sidebar ── */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col transition-transform duration-300 lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
        style={{ background: "var(--bg-surface)", borderRight: "1px solid var(--bg-border)" }}
      >
        {/* Logo */}
        <div className="flex h-16 shrink-0 items-center justify-between px-5"
          style={{ borderBottom: "1px solid var(--bg-border)" }}>
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg font-black text-sm"
              style={{ background: "linear-gradient(135deg,#D4AF37,#A8860A)", color: "#080810" }}>N</div>
            <div>
              <div className="text-sm font-black leading-tight"
                style={{ background: "linear-gradient(135deg,#D4AF37,#F0D060)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                NegoLinks
              </div>
              <div className="text-[9px] font-medium leading-tight tracking-wide uppercase"
                style={{ color: "var(--text-muted)" }}>Hotel & Hospitality ERP</div>
            </div>
          </div>
          <button className="lg:hidden rounded-lg p-1.5 hover:bg-white/5" onClick={() => setOpen(false)}>
            <X size={16} style={{ color: "var(--text-muted)" }} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto space-y-0.5 px-3 py-3">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                  isActive ? "active-nav" : "inactive-nav"
                }`
              }
              style={({ isActive }) => isActive ? {
                background: "var(--accent-glow)",
                color: "var(--accent-light)",
                borderLeft: "3px solid var(--accent-primary)",
              } : {
                color: "var(--text-secondary)",
              }}
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div className="shrink-0 px-4 py-3" style={{ borderTop: "1px solid var(--bg-border)" }}>
          <p className="text-center text-[10px]" style={{ color: "var(--text-muted)" }}>
            Powered by NegoLinks Enterprise Suite
          </p>
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="flex h-16 shrink-0 items-center justify-between px-4 gap-4"
          style={{ background: "rgba(14,14,28,0.85)", backdropFilter: "blur(10px)", borderBottom: "1px solid var(--bg-border)" }}>
          <div className="flex items-center gap-3">
            <button className="lg:hidden rounded-xl p-2 hover:bg-white/5" onClick={() => setOpen(true)}>
              <Menu size={18} style={{ color: "var(--text-secondary)" }} />
            </button>
            <PropertySwitcher />
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm sm:inline" style={{ color: "var(--text-secondary)" }}>
              {profile?.full_name ?? profile?.email}
            </span>
            <NotificationBell />
            <button onClick={() => signOut()} aria-label="Sign out"
              className="rounded-xl p-2 transition hover:bg-white/5"
              style={{ color: "var(--text-secondary)" }}>
              <LogOut size={18} />
            </button>
          </div>
        </header>

        {/* DEMO MODE banner (NegoLinks standard §6.8) */}
        {demoCount > 0 && (
          <div className="flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-bold tracking-wide"
            style={{
              background: "linear-gradient(90deg, var(--accent-glow), transparent)",
              borderBottom: "1px solid var(--accent-border)",
              color: "var(--accent-light)",
            }}>
            <Zap size={13} /> DEMO MODE — Sample Data Loaded
          </div>
        )}

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6"
          style={{ background: "var(--bg-primary)" }}>
          {children}
        </main>
      </div>
    </div>
  );
}
