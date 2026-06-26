// ============================================================================
// AI — settings and usage. The settings row holds the *real* provider + key,
// readable only by a super admin (enforced by RLS: ai_settings_super_only).
// The rest of the app never reads this; it calls the ai-generate edge function,
// which resolves the provider server-side. So provider names live only here
// (where the super admin configures them) and never reach standard users.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

// Mirrors the ai_provider enum. These strings are visible ONLY on the
// super-admin settings screen — never in the Copilot or any user-facing view.
export const AI_PROVIDERS = ["anthropic", "openai", "google", "xai", "groq", "mistral", "custom"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export interface AiSettings {
  id: string;
  provider: AiProvider;
  model: string | null;
  base_url: string | null;
  is_enabled: boolean;
  monthly_quota: number;
  // Never bound to an input — used only to show whether a key is on file.
  api_key_encrypted: string | null;
}

// `enabled` is gated by the caller (super-admin only) to avoid RLS-denied noise.
export function useAiSettings(isSuperAdmin: boolean) {
  return useQuery({
    queryKey: ["ai-settings"],
    enabled: isSuperAdmin,
    queryFn: async (): Promise<AiSettings | null> => {
      const { data, error } = await supabase
        .from("ai_settings")
        .select("id, provider, model, base_url, is_enabled, monthly_quota, api_key_encrypted")
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as AiSettings) ?? null;
    },
  });
}

export function useUpsertAiSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      provider: AiProvider;
      model?: string;
      base_url?: string;
      is_enabled: boolean;
      monthly_quota: number;
      // Only sent when the admin enters a new key; omitted leaves the existing one.
      api_key?: string;
    }) => {
      const row: Record<string, unknown> = {
        organization_id: input.organization_id,
        provider: input.provider,
        model: input.model || null,
        base_url: input.base_url || null,
        is_enabled: input.is_enabled,
        monthly_quota: input.monthly_quota,
      };
      if (input.api_key && input.api_key.trim()) {
        // In production this should be a vault reference / ciphertext; the edge
        // function reads it server-side via the service role.
        row.api_key_encrypted = input.api_key.trim();
      }
      const { error } = await supabase
        .from("ai_settings")
        .upsert(row, { onConflict: "organization_id" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-settings"] }),
  });
}

export interface AiUsageSummary {
  total: number;
  failures: number;
  byFeature: Record<string, number>;
}

// This month's usage, for the quota meter on the settings screen.
export function useAiUsageSummary(isSuperAdmin: boolean) {
  return useQuery({
    queryKey: ["ai-usage"],
    enabled: isSuperAdmin,
    refetchInterval: 60_000,
    queryFn: async (): Promise<AiUsageSummary> => {
      const monthStart = new Date().toISOString().slice(0, 8) + "01";
      const { data, error } = await supabase
        .from("ai_usage_logs")
        .select("feature, success")
        .gte("created_at", monthStart + "T00:00:00Z")
        .limit(5000);
      if (error) throw error;
      const rows = (data ?? []) as { feature: string; success: boolean }[];
      const byFeature: Record<string, number> = {};
      let failures = 0;
      for (const r of rows) {
        byFeature[r.feature] = (byFeature[r.feature] ?? 0) + 1;
        if (!r.success) failures += 1;
      }
      return { total: rows.length, failures, byFeature };
    },
  });
}
