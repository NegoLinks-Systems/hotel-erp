// ============================================================================
// AI CLIENT — thin browser wrapper around the ai-generate edge function.
// Knows nothing about which provider is configured. Returns branded results.
// ============================================================================
import { supabase } from "@/lib/supabase";
import { AI_BRAND, type AiFeature } from "@/lib/ai/branding";

export interface GenerateArgs {
  feature: AiFeature;
  prompt: string;
  system?: string;
  documentType?: "pdf" | "docx" | "xlsx" | "letter" | "email";
  maxTokens?: number;
}

export interface GenerateResult {
  content: string;
  engine: string; // always AI_BRAND.engine
}

export async function generate(args: GenerateArgs): Promise<GenerateResult> {
  const { data, error } = await supabase.functions.invoke("ai-generate", {
    body: {
      feature: args.feature,
      prompt: args.prompt,
      system: args.system,
      document_type: args.documentType,
      max_tokens: args.maxTokens,
    },
  });

  if (error) throw new Error(error.message || "The intelligence engine is unavailable.");
  if ((data as any)?.error) throw new Error((data as any).error);

  return {
    content: (data as any).content ?? "",
    engine: (data as any).engine ?? AI_BRAND.engine,
  };
}

// Convenience helpers used by the Copilot / document features.
export const ai = {
  copilot: (prompt: string, system?: string) =>
    generate({ feature: "copilot", prompt, system }),

  analyze: (prompt: string) =>
    generate({ feature: "analysis", prompt, maxTokens: 1500 }),

  document: (prompt: string, documentType: GenerateArgs["documentType"]) =>
    generate({ feature: "document", prompt, documentType, maxTokens: 3000 }),
};
