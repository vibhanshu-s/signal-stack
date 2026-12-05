import { getRuntimeSettings, getSecretKey } from "@/lib/db/repository";
import type { LLMProviderName } from "@/lib/types";

export interface LLMCompletionResult<T> {
  ok: boolean;
  data?: T;
  provider: string;
  mode: "llm" | "deterministic_nlp";
  error?: string;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) return fenceMatch[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const firstBracket = trimmed.indexOf("[");
  let start = -1;
  if (firstBrace >= 0 && firstBracket >= 0) {
    start = Math.min(firstBrace, firstBracket);
  } else {
    start = Math.max(firstBrace, firstBracket);
  }
  if (start > 0) {
    return trimmed.slice(start);
  }
  return trimmed;
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned empty response");
  return text;
}

async function callOpenAICompatible(
  endpoint: string,
  apiKey: string | null,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  extraHeaders?: Record<string, string>
): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(extraHeaders ?? {}),
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Provider HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content;
  if (!text) throw new Error("Provider returned empty completion");
  return text;
}

async function callOllama(
  baseUrl: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/api/chat`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Ollama HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }
  const json = (await res.json()) as { message?: { content?: string } };
  const text = json.message?.content;
  if (!text) throw new Error("Ollama returned empty message");
  return text;
}

export async function completeJsonWithFreeRouter<T>(params: {
  systemPrompt: string;
  userPrompt: string;
  validate?: (value: unknown) => value is T;
}): Promise<LLMCompletionResult<T>> {
  const settings = getRuntimeSettings();
  const preferred: LLMProviderName = settings.preferredProvider;

  if (preferred === "deterministic") {
    return {
      ok: false,
      provider: "deterministic-nlp",
      mode: "deterministic_nlp",
    };
  }

  const candidates: Array<() => Promise<{ provider: string; raw: string }>> = [];

  const geminiKey = getSecretKey("gemini");
  const groqKey = getSecretKey("groq");
  const openrouterKey = getSecretKey("openrouter");

  const addGemini = () => {
    if (!geminiKey) return;
    candidates.push(async () => ({
      provider: `gemini:${settings.geminiModel}`,
      raw: await callGemini(
        geminiKey,
        settings.geminiModel,
        params.systemPrompt,
        params.userPrompt
      ),
    }));
  };

  const addGroq = () => {
    if (!groqKey) return;
    candidates.push(async () => ({
      provider: `groq:${settings.groqModel}`,
      raw: await callOpenAICompatible(
        "https://api.groq.com/openai/v1/chat/completions",
        groqKey,
        settings.groqModel,
        params.systemPrompt,
        params.userPrompt
      ),
    }));
  };

  const addOpenRouter = () => {
    if (!openrouterKey) return;
    candidates.push(async () => ({
      provider: `openrouter:${settings.openrouterModel}`,
      raw: await callOpenAICompatible(
        "https://openrouter.ai/api/v1/chat/completions",
        openrouterKey,
        settings.openrouterModel,
        params.systemPrompt,
        params.userPrompt,
        { "X-Title": "Signal Stack" }
      ),
    }));
  };

  const addOllama = () => {
    if (!settings.ollamaBaseUrl) return;
    candidates.push(async () => ({
      provider: `ollama:${settings.ollamaModel}`,
      raw: await callOllama(
        settings.ollamaBaseUrl,
        settings.ollamaModel,
        params.systemPrompt,
        params.userPrompt
      ),
    }));
  };

  if (preferred === "gemini") addGemini();
  else if (preferred === "groq") addGroq();
  else if (preferred === "openrouter") addOpenRouter();
  else if (preferred === "ollama") addOllama();
  else {
    addGemini();
    addGroq();
    addOpenRouter();
    // Only probe localhost Ollama in auto mode if explicitly configured via env
    if (process.env.OLLAMA_BASE_URL) {
      addOllama();
    }
  }

  const errors: string[] = [];
  for (const attempt of candidates) {
    try {
      const { provider, raw } = await attempt();
      const cleaned = stripJsonFences(raw);
      const parsed: unknown = JSON.parse(cleaned);
      if (params.validate && !params.validate(parsed)) {
        errors.push(`${provider}: JSON schema validation failed`);
        continue;
      }
      return {
        ok: true,
        data: parsed as T,
        provider,
        mode: "llm",
      };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  return {
    ok: false,
    provider: "deterministic-nlp",
    mode: "deterministic_nlp",
    error: errors.length > 0 ? errors.join(" | ") : undefined,
  };
}
