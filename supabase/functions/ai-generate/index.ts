// ============================================================================
// EDGE FUNCTION: ai-generate
// The ONLY place an AI provider is ever named. Runs server-side with the
// service role. The browser calls this function with a branded "feature" and a
// prompt; the provider + key are read from ai_settings and never leave the server.
//
// Deploy:  supabase functions deploy ai-generate --no-verify-jwt=false
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY are injected automatically.
// ============================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface GenerateRequest {
  feature: string;            // "copilot" | "document" | "analysis" | ...
  prompt: string;
  system?: string;
  document_type?: string;     // pdf | docx | xlsx | letter ...
  max_tokens?: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Client bound to the caller's JWT — used to identify the user + their org.
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return json({ error: "Unauthorized" }, 401);
    }
    const user = userData.user;

    // Service client — bypasses RLS to read the protected ai_settings row.
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: profile } = await admin
      .from("profiles").select("organization_id").eq("id", user.id).single();
    const orgId = profile?.organization_id;
    if (!orgId) return json({ error: "No organization context" }, 403);

    const { data: settings } = await admin
      .from("ai_settings").select("*").eq("organization_id", orgId).single();

    if (!settings || !settings.is_enabled) {
      return json({ error: "The intelligence engine is not enabled for this account." }, 403);
    }

    // Quota enforcement (calls this month).
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const { count } = await admin
      .from("ai_usage_logs")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .gte("created_at", monthStart.toISOString());
    if (typeof settings.monthly_quota === "number" && (count ?? 0) >= settings.monthly_quota) {
      return json({ error: "Monthly intelligence quota reached." }, 429);
    }

    const body = (await req.json()) as GenerateRequest;
    if (!body?.prompt) return json({ error: "Missing prompt" }, 400);

    const apiKey = await resolveApiKey(settings);   // decrypt / vault lookup
    let output = "";

    // ---- The only switch that knows real provider names -------------------
    switch (settings.provider) {
      case "anthropic":
        output = await callAnthropic(apiKey, settings.model ?? "claude-sonnet-4-6", body);
        break;
      case "openai":
      case "groq":
      case "mistral":
      case "xai":
      case "custom":
        output = await callOpenAICompatible(apiKey, settings, body);
        break;
      case "google":
        output = await callGemini(apiKey, settings.model ?? "gemini-1.5-pro", body);
        break;
      default:
        return json({ error: "Intelligence engine misconfigured." }, 500);
    }

    await admin.from("ai_usage_logs").insert({
      organization_id: orgId,
      user_id: user.id,
      feature: body.feature ?? "copilot",
      document_type: body.document_type ?? null,
      success: true,
    });

    // NOTE: the response is intentionally provider-agnostic.
    return json({ content: output, engine: "Hospitality Intelligence" });
  } catch (e) {
    return json({ error: (e as Error).message ?? "Generation failed" }, 500);
  }
});

// --- Provider adapters ------------------------------------------------------
async function callAnthropic(key: string, model: string, b: GenerateRequest) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: b.max_tokens ?? 2000,
      system: b.system ?? "You are an internal hospitality business assistant.",
      messages: [{ role: "user", content: b.prompt }],
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message ?? "Generation failed");
  return (d.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("\n");
}

async function callOpenAICompatible(key: string, settings: any, b: GenerateRequest) {
  const base = settings.base_url ?? "https://api.openai.com/v1";
  const r = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: settings.model ?? "gpt-4o-mini",
      max_tokens: b.max_tokens ?? 2000,
      messages: [
        { role: "system", content: b.system ?? "You are an internal hospitality business assistant." },
        { role: "user", content: b.prompt },
      ],
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message ?? "Generation failed");
  return d.choices?.[0]?.message?.content ?? "";
}

async function callGemini(key: string, model: string, b: GenerateRequest) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: b.system ?? "Internal hospitality assistant." }] },
      contents: [{ role: "user", parts: [{ text: b.prompt }] }],
    }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message ?? "Generation failed");
  return d.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("\n") ?? "";
}

// Replace with KMS/Vault decryption in production. Here: pass-through / env fallback.
async function resolveApiKey(settings: any): Promise<string> {
  return settings.api_key_encrypted || Deno.env.get("FALLBACK_AI_KEY") || "";
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  });
}
