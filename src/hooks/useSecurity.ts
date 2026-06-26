// ============================================================================
// SECURITY — incident log and visitor sign-in/out register.
//
// Incidents carry a severity and a simple status lifecycle. Visitor logs are an
// on-site register: signing a visitor in opens a row (checked_out_at null);
// signing out stamps the departure. A visitor can optionally be linked to the
// guest they're visiting and the room, so the front desk has a record of who's
// on the property and why.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export const INCIDENT_STATUSES = ["open", "investigating", "resolved", "closed"] as const;
export const SEVERITIES = ["low", "medium", "high", "urgent"] as const;

export interface Incident {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  location: string | null;
  status: string;
  occurred_at: string;
}

export interface VisitorLog {
  id: string;
  visitor_name: string;
  purpose: string | null;
  id_number: string | null;
  checked_in_at: string;
  checked_out_at: string | null;
  visiting_guest: { full_name: string } | null;
  room: { room_number: string } | null;
}

// ---- Incidents --------------------------------------------------------------
export function useIncidents(propertyId: string, status?: string) {
  return useQuery({
    queryKey: ["incidents", propertyId, status ?? ""],
    enabled: !!propertyId,
    queryFn: async (): Promise<Incident[]> => {
      let q = supabase
        .from("incidents")
        .select("id, title, description, severity, location, status, occurred_at")
        .eq("property_id", propertyId)
        .order("occurred_at", { ascending: false })
        .limit(300);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Incident[];
    },
  });
}

export function useCreateIncident(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      title: string;
      description?: string;
      severity: string;
      location?: string;
      occurred_at?: string;
      reported_by?: string;
    }) => {
      const { error } = await supabase.from("incidents").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        title: input.title,
        description: input.description,
        severity: input.severity,
        location: input.location,
        occurred_at: input.occurred_at ?? new Date().toISOString(),
        reported_by: input.reported_by,
        status: "open",
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["incidents", propertyId] }),
  });
}

export function useUpdateIncidentStatus(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("incidents").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["incidents", propertyId] }),
  });
}

// ---- Visitor logs -----------------------------------------------------------
export function useVisitorLogs(propertyId: string, onsiteOnly: boolean) {
  return useQuery({
    queryKey: ["visitors", propertyId, onsiteOnly ? "onsite" : "all"],
    enabled: !!propertyId,
    queryFn: async (): Promise<VisitorLog[]> => {
      let q = supabase
        .from("visitor_logs")
        .select("id, visitor_name, purpose, id_number, checked_in_at, checked_out_at, visiting_guest:guests(full_name), room:rooms(room_number)")
        .eq("property_id", propertyId)
        .order("checked_in_at", { ascending: false })
        .limit(300);
      if (onsiteOnly) q = q.is("checked_out_at", null);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as VisitorLog[];
    },
  });
}

export function useSignInVisitor(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      visitor_name: string;
      purpose?: string;
      id_number?: string;
      visiting_guest_id?: string;
      room_id?: string;
      logged_by?: string;
    }) => {
      const { error } = await supabase.from("visitor_logs").insert({
        organization_id: input.organization_id,
        property_id: propertyId,
        visitor_name: input.visitor_name,
        purpose: input.purpose,
        id_number: input.id_number,
        visiting_guest_id: input.visiting_guest_id,
        room_id: input.room_id,
        logged_by: input.logged_by,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["visitors", propertyId] }),
  });
}

export function useSignOutVisitor(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("visitor_logs")
        .update({ checked_out_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["visitors", propertyId] }),
  });
}
