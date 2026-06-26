// ============================================================================
// SETTINGS — the per-property profile, branding assets, and document templates.
//
// Branding URLs (logo / banner / letterhead / stamp) are stored on the property
// row and point at Supabase Storage objects. The upload helper pushes a file to
// the `hotel-media` bucket and returns its public URL; you can also paste a URL
// directly, so the screen still works before Storage is configured.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export const PROPERTY_TYPES = ["hotel", "resort", "guest_house", "apartment", "lodge", "short_let", "hostel"] as const;
export const BRANDING_BUCKET = "hotel-media";

export interface Property {
  id: string;
  name: string;
  type: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  currency: string | null;
  timezone: string | null;
  check_in_time: string | null;
  check_out_time: string | null;
  logo_url: string | null;
  banner_url: string | null;
  letterhead_url: string | null;
  stamp_url: string | null;
  social_links: Record<string, string>;
}

export interface DocTemplate {
  id: string;
  name: string;
  category: string | null;
  body: string;
  is_active: boolean;
}

// ---- Property profile -------------------------------------------------------
export function useProperty(propertyId: string) {
  return useQuery({
    queryKey: ["property", propertyId],
    enabled: !!propertyId,
    queryFn: async (): Promise<Property | null> => {
      const { data, error } = await supabase
        .from("properties")
        .select("id, name, type, email, phone, whatsapp, website, address_line1, address_line2, city, state, country, currency, timezone, check_in_time, check_out_time, logo_url, banner_url, letterhead_url, stamp_url, social_links")
        .eq("id", propertyId)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as Property) ?? null;
    },
  });
}

export function useUpdateProperty(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Property>) => {
      const { id, ...rest } = patch as Property;
      void id;
      const { error } = await supabase.from("properties").update(rest).eq("id", propertyId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["property", propertyId] });
    },
  });
}

// ---- Branding asset upload --------------------------------------------------
export type BrandingKind = "logo" | "banner" | "letterhead" | "stamp";

export function useUploadBrandingAsset(propertyId: string) {
  return useMutation({
    mutationFn: async ({ kind, file, organizationId }: { kind: BrandingKind; file: File; organizationId: string }) => {
      const ext = file.name.split(".").pop() || "png";
      const path = `${organizationId}/${propertyId}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(BRANDING_BUCKET).upload(path, file, {
        upsert: true,
        cacheControl: "3600",
      });
      if (error) throw error;
      const { data } = supabase.storage.from(BRANDING_BUCKET).getPublicUrl(path);
      return data.publicUrl;
    },
  });
}

// ---- Document templates -----------------------------------------------------
export function useDocumentTemplates(organizationId: string) {
  return useQuery({
    queryKey: ["doc-templates", organizationId],
    enabled: !!organizationId,
    queryFn: async (): Promise<DocTemplate[]> => {
      const { data, error } = await supabase
        .from("document_templates")
        .select("id, name, category, body, is_active")
        .eq("organization_id", organizationId)
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as DocTemplate[];
    },
  });
}

export function useUpsertDocumentTemplate(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; category?: string; body: string }) => {
      if (input.id) {
        const { error } = await supabase
          .from("document_templates")
          .update({ name: input.name, category: input.category, body: input.body })
          .eq("id", input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("document_templates").insert({
          organization_id: organizationId,
          name: input.name,
          category: input.category,
          body: input.body,
          is_active: true,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["doc-templates", organizationId] }),
  });
}

export function useToggleTemplate(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("document_templates").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["doc-templates", organizationId] }),
  });
}
