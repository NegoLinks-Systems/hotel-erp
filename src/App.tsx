import { Routes, Route, Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { PropertyProvider, useProperty } from "@/contexts/PropertyContext";
import { AppShell } from "@/components/layout/AppShell";
import { LoginPage } from "@/pages/auth/LoginPage";
import { DashboardPage } from "@/pages/dashboard/DashboardPage";
import { ReservationsPage } from "@/pages/reservations/ReservationsPage";
import { RoomsPage } from "@/pages/rooms/RoomsPage";
import { GuestsPage } from "@/pages/guests/GuestsPage";
import { HousekeepingPage } from "@/pages/housekeeping/HousekeepingPage";
import { FrontDeskPage } from "@/pages/frontdesk/FrontDeskPage";
import { FinancePage } from "@/pages/finance/FinancePage";
import { InventoryPage } from "@/pages/inventory/InventoryPage";
import { MaintenancePage } from "@/pages/maintenance/MaintenancePage";
import { HRPage } from "@/pages/hr/HRPage";
import { CopilotPage } from "@/pages/copilot/CopilotPage";
import { AiSettingsPage } from "@/pages/settings/AiSettingsPage";
import { SettingsPage } from "@/pages/settings/SettingsPage";
import { SecurityPage } from "@/pages/security/SecurityPage";
import { ReportsPage } from "@/pages/reports/ReportsPage";
import { PosPage } from "@/pages/pos/PosPage";
import { GuestPortal } from "@/pages/portal/GuestPortal";
import { BookingPage } from "@/pages/booking/BookingPage";

// Resolves the active property from the multi-property context.
function StaffApp() {
  const { activePropertyId: propertyId } = useProperty();
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage propertyId={propertyId} />} />
        <Route path="/reservations" element={<ReservationsPage propertyId={propertyId} />} />
        <Route path="/frontdesk" element={<FrontDeskPage propertyId={propertyId} />} />
        <Route path="/rooms" element={<RoomsPage propertyId={propertyId} />} />
        <Route path="/guests" element={<GuestsPage />} />
        <Route path="/housekeeping" element={<HousekeepingPage propertyId={propertyId} />} />
        <Route path="/finance" element={<FinancePage propertyId={propertyId} />} />
        <Route path="/pos" element={<PosPage propertyId={propertyId} />} />
        <Route path="/inventory" element={<InventoryPage propertyId={propertyId} />} />
        <Route path="/maintenance" element={<MaintenancePage propertyId={propertyId} />} />
        <Route path="/hr" element={<HRPage propertyId={propertyId} />} />
        <Route path="/security" element={<SecurityPage propertyId={propertyId} />} />
        <Route path="/reports" element={<ReportsPage propertyId={propertyId} />} />
        <Route path="/copilot" element={<CopilotPage propertyId={propertyId} />} />
        <Route path="/settings" element={<SettingsPage propertyId={propertyId} />} />
        <Route path="/ai-settings" element={<AiSettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  const { loading, session, roles } = useAuth();

  // The Online Booking Engine is fully public — anyone can reach it, logged in
  // or not. Short-circuit before the loading/session gates so it never bounces
  // an anonymous visitor to the login screen.
  if (window.location.pathname.startsWith("/book")) {
    return <BookingPage />;
  }

  if (loading) {
    return (
      <div className="grid h-full place-items-center text-slate-400">Loading…</div>
    );
  }

  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // Staff have at least one operational role; a guest-portal account has none
  // (or only the 'guest' role). Route the two experiences apart so guests never
  // land in the staff console — and RLS keeps them to their own data regardless.
  const isStaff = roles.some((r) => r !== "guest");
  if (!isStaff) {
    return <GuestPortal />;
  }

  return (
    <PropertyProvider>
      <StaffApp />
    </PropertyProvider>
  );
}
