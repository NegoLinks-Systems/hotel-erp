import { type ReactNode, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, CalendarCheck, BedDouble, Users, Receipt, Boxes,
  Wrench, Sparkles, Menu, Moon, Sun, LogOut, BrainCircuit, DoorOpen, UserCog, Settings2, ShieldAlert, SlidersHorizontal, ShoppingCart, BarChart3,
} from "lucide-react";
import { PropertySwitcher } from "@/components/layout/PropertySwitcher";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { useAuth } from "@/contexts/AuthContext";
import { AI_BRAND } from "@/lib/ai/branding";
import type { Permission } from "@/lib/rbac";

interface NavItem { to: string; label: string; icon: ReactNode; perm: Permission; adminOnly?: boolean; }

const NAV: NavItem[] = [
  { to: "/dashboard", label: "Executive Dashboard", icon: <LayoutDashboard size={18} />, perm: "reports:read" },
  { to: "/reservations", label: "Reservations", icon: <CalendarCheck size={18} />, perm: "reservations:read" },
  { to: "/frontdesk", label: "Front Desk", icon: <DoorOpen size={18} />, perm: "reservations:read" },
  { to: "/rooms", label: "Rooms", icon: <BedDouble size={18} />, perm: "rooms:read" },
  { to: "/guests", label: "Guests", icon: <Users size={18} />, perm: "guests:read" },
  { to: "/finance", label: "Finance", icon: <Receipt size={18} />, perm: "finance:read" },
  { to: "/pos", label: "Point of Sale", icon: <ShoppingCart size={18} />, perm: "pos:write" },
  { to: "/inventory", label: "Inventory", icon: <Boxes size={18} />, perm: "inventory:read" },
  { to: "/maintenance", label: "Maintenance", icon: <Wrench size={18} />, perm: "maintenance:read" },
  { to: "/housekeeping", label: "Housekeeping", icon: <Sparkles size={18} />, perm: "housekeeping:read" },
  { to: "/hr", label: "Human Resources", icon: <UserCog size={18} />, perm: "hr:read" },
  { to: "/security", label: "Security", icon: <ShieldAlert size={18} />, perm: "security:read" },
  { to: "/reports", label: "Reports", icon: <BarChart3 size={18} />, perm: "reports:read" },
  { to: "/copilot", label: AI_BRAND.copilot, icon: <BrainCircuit size={18} />, perm: "ai:read" },
  { to: "/settings", label: "Settings", icon: <SlidersHorizontal size={18} />, perm: "settings:read" },
  { to: "/ai-settings", label: "AI Settings", icon: <Settings2 size={18} />, perm: "ai:read", adminOnly: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, roles, can, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(document.documentElement.classList.contains("dark"));

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    setDark(next);
  }

  const visibleNav = NAV.filter((n) =>
    n.adminOnly ? roles.includes("super_admin") : (can(n.perm) || roles.includes("super_admin"))
  );

  return (
    <div className="flex h-full">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 transform border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center gap-2 px-4 font-semibold tracking-tight">
          <BedDouble className="text-brand" size={20} />
          Hospitality ERP
        </div>
        <nav className="space-y-1 px-2 py-2">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                  isActive
                    ? "bg-brand/10 font-medium text-brand"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`
              }
            >
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
              <Menu size={20} />
            </button>
            <PropertySwitcher />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="hidden text-sm text-slate-500 sm:inline">{profile?.full_name ?? profile?.email}</span>
            <NotificationBell />
            <button onClick={toggleTheme} aria-label="Toggle theme" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button onClick={() => signOut()} aria-label="Sign out" className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800">
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
