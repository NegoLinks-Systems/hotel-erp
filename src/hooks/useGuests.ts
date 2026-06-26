// ============================================================================
// GUESTS — the guest registry. Trigram index on full_name (see schema) makes
// the search query fast. Same hook pattern as the rest of the app.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface Guest {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  nationality: string | null;
  is_vip: boolean;
  loyalty_points: number;
  created_at: string;
}

const keys = {
  guests: (orgId: string, search?: string) => ["guests", orgId, search ?? ""] as const,
};

export function useGuests(organizationId: string, search?: string) {
  return useQuery({
    queryKey: keys.guests(organizationId, search),
    enabled: !!organizationId,
    queryFn: async (): Promise<Guest[]> => {
      let q = supabase
        .from("guests")
        .select("id, full_name, email, phone, whatsapp, nationality, is_vip, loyalty_points, created_at")
        .eq("organization_id", organizationId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200);
      if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        q = q.or(`full_name.ilike.${term},phone.ilike.${term},email.ilike.${term}`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Guest[];
    },
  });
}

export function useCreateGuest(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      full_name: string;
      phone?: string;
      email?: string;
      whatsapp?: string;
      nationality?: string;
      is_vip?: boolean;
    }) => {
      const { data, error } = await supabase
        .from("guests")
        .insert({ ...input, organization_id: organizationId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guests", organizationId] }),
  });
}

export function useToggleVip(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, is_vip }: { id: string; is_vip: boolean }) => {
      const { error } = await supabase.from("guests").update({ is_vip }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["guests", organizationId] }),
  });
}
