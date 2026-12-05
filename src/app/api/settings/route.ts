import { NextRequest, NextResponse } from "next/server";
import { getRuntimeSettings, setSetting } from "@/lib/db/repository";
import type { LLMProviderName } from "@/lib/types";

export async function GET() {
  return NextResponse.json({ settings: getRuntimeSettings() });
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as {
    preferredProvider?: LLMProviderName;
    geminiApiKey?: string;
    geminiModel?: string;
    groqApiKey?: string;
    groqModel?: string;
    openrouterApiKey?: string;
    openrouterModel?: string;
    ollamaBaseUrl?: string;
    ollamaModel?: string;
    schedulerEnabled?: boolean;
  };

  if (body.preferredProvider) setSetting("preferred_provider", body.preferredProvider);
  if (typeof body.geminiApiKey === "string" && body.geminiApiKey.trim()) {
    setSetting("gemini_api_key", body.geminiApiKey.trim());
  }
  if (body.geminiModel) setSetting("gemini_model", body.geminiModel.trim());
  if (typeof body.groqApiKey === "string" && body.groqApiKey.trim()) {
    setSetting("groq_api_key", body.groqApiKey.trim());
  }
  if (body.groqModel) setSetting("groq_model", body.groqModel.trim());
  if (typeof body.openrouterApiKey === "string" && body.openrouterApiKey.trim()) {
    setSetting("openrouter_api_key", body.openrouterApiKey.trim());
  }
  if (body.openrouterModel) {
    setSetting("openrouter_model", body.openrouterModel.trim());
  }
  if (body.ollamaBaseUrl) setSetting("ollama_base_url", body.ollamaBaseUrl.trim());
  if (body.ollamaModel) setSetting("ollama_model", body.ollamaModel.trim());
  if (typeof body.schedulerEnabled === "boolean") {
    setSetting("scheduler_enabled", String(body.schedulerEnabled));
  }

  return NextResponse.json({ settings: getRuntimeSettings() });
}
