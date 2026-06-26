// ============================================================================
// Database types.
// This is a minimal hand-written surface so the app type-checks before you have
// a live project. Once your migrations are applied, regenerate the FULL, exact
// types from your schema:
//
//     npm run types        # supabase gen types typescript --linked
//
// That command overwrites this file with precise Row/Insert/Update types for
// every table, which is what you want in production.
// ============================================================================

type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

// Permissive fallbacks so untyped table access compiles before codegen. These
// must structurally satisfy supabase-js's `GenericSchema`, otherwise the client
// resolves the whole schema to `never` and no query type-checks. Using `any` on
// Row/Insert/Update keeps payloads permissive until you run:
//     npm run types
// which overwrites this file with precise per-table types (full type safety).
type GenericTable = {
  Row: any;
  Insert: any;
  Update: any;
  Relationships: [];
};

type GenericFunctionStub = {
  Args: Record<string, unknown>;
  Returns: unknown;
};

export interface Database {
  public: {
    Tables: Record<string, GenericTable>;
    Views: Record<string, GenericTable>;
    Functions: Record<string, GenericFunctionStub>;
    Enums: {
      app_role:
        | "super_admin" | "group_admin" | "hotel_manager" | "front_desk"
        | "reservation_officer" | "housekeeping_manager" | "housekeeping_staff"
        | "accountant" | "restaurant_manager" | "restaurant_staff" | "store_manager"
        | "maintenance_officer" | "security_officer" | "guest";
    };
    CompositeTypes: Record<string, unknown>;
  };
}

export type { Json };
