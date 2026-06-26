// ============================================================================
// RBAC — central permission matrix. Mirrors the database app_role enum and the
// RLS policies. Use `can()` in the UI to show/hide actions; RLS is the real
// enforcement layer on the server. UI checks are for UX, not security.
// ============================================================================

export type AppRole =
  | "super_admin" | "group_admin" | "hotel_manager" | "front_desk"
  | "reservation_officer" | "housekeeping_manager" | "housekeeping_staff"
  | "accountant" | "restaurant_manager" | "restaurant_staff" | "store_manager"
  | "maintenance_officer" | "security_officer" | "guest";

// A permission is "<module>:<action>". '*' = wildcard.
export type Permission = string;

const FULL = ["*:*"];

export const ROLE_PERMISSIONS: Record<AppRole, Permission[]> = {
  super_admin: FULL,
  group_admin: [
    "settings:*", "properties:*", "reports:*", "users:*", "ai:*",
    "reservations:*", "rooms:*", "guests:*", "finance:*", "inventory:*",
    "housekeeping:*", "maintenance:*", "hr:*", "security:*",
  ],
  hotel_manager: [
    "settings:read", "settings:write", "properties:read", "reports:*", "ai:*",
    "reservations:*", "rooms:*", "guests:*", "finance:*", "inventory:*",
    "housekeeping:*", "maintenance:*", "hr:read", "security:read", "users:read",
  ],
  front_desk: [
    "reservations:read", "reservations:write", "checkin:*", "checkout:*",
    "guests:read", "guests:write", "rooms:read", "pos:write", "reports:read",
  ],
  reservation_officer: [
    "reservations:*", "guests:read", "guests:write", "rooms:read", "reports:read",
  ],
  housekeeping_manager: [
    "housekeeping:*", "rooms:read", "rooms:write", "inventory:read", "reports:read",
  ],
  housekeeping_staff: ["housekeeping:read", "housekeeping:write", "rooms:read"],
  accountant: [
    "finance:*", "reports:*", "invoices:*", "payments:*", "pos:read", "inventory:read",
  ],
  restaurant_manager: [
    "restaurant:*", "pos:*", "inventory:read", "inventory:write", "reports:read",
  ],
  restaurant_staff: ["restaurant:read", "restaurant:write", "pos:write"],
  store_manager: ["inventory:*", "suppliers:*", "purchasing:*", "reports:read"],
  maintenance_officer: ["maintenance:*", "rooms:read", "assets:*"],
  security_officer: ["security:*", "visitors:*", "incidents:*", "reports:read"],
  guest: ["portal:read", "portal:book", "portal:pay", "feedback:write"],
};

export function can(roles: AppRole[], permission: Permission): boolean {
  const [mod, action] = permission.split(":");
  return roles.some((role) =>
    (ROLE_PERMISSIONS[role] ?? []).some((p) => {
      const [pm, pa] = p.split(":");
      const modOk = pm === "*" || pm === mod;
      const actOk = pa === "*" || pa === action;
      return modOk && actOk;
    })
  );
}

// Human labels for the role-selector UI.
export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Admin",
  group_admin: "Group Administrator",
  hotel_manager: "Hotel Manager",
  front_desk: "Front Desk Officer",
  reservation_officer: "Reservation Officer",
  housekeeping_manager: "Housekeeping Manager",
  housekeeping_staff: "Housekeeping Staff",
  accountant: "Accountant",
  restaurant_manager: "Restaurant Manager",
  restaurant_staff: "Restaurant Staff",
  store_manager: "Store Manager",
  maintenance_officer: "Maintenance Officer",
  security_officer: "Security Officer",
  guest: "Guest",
};
