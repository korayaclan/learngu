import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { z } from "zod";
import { logCall, type AITask } from "@/lib/ai-log";
import { CancelledTaskError, isAiTaskCancelled } from "./bg-tasks";
import { aiProviderSetting, anthropicKeySetting, MOBILE_AI_PRESETS, openAISettings, readSettings } from "./settings";

export type AIProvider = "local" | "anthropic" | "openai";

export const MODELS = {
  fast: "claude-haiku-5-5",
  smart: "claude-sonnet-5-5",
} as const;

export type ModelTier = keyof typeof MODELS;

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type CallAIOptions = {
  system?: string;
  history?: ChatTurn[];
  model?: ModelTier;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
  task?: AITask;
};

export class AIError extends Error {
  constructor(
    message: string,
    readonly kind: "refusal" | "max_tokens" | "parse" | "config",
  ) {
    super(message);
    this.name = "AIError";
  }
}

export function getProvider(): AIProvider {
  return aiProviderSetting();
}

/** Orijinal fetch (interceptor kurulmadan önce kaydedilir). */
let nativeWebFetch: typeof fetch = (...args) => globalThis.fetch(...args);
export function setRawFetch(fn: typeof fetch) {
  nativeWebFetch = fn;
}

type HttpResult = { status: number; ok: boolean; data: unknown; text: string; retryAfterMs: number | null };

function parseRetryAfterMs(headers: Record<string, string> | Headers | undefined): number | null {
  if (!headers) return null;
  let raw: string | null = null;
  if (typeof (headers as Headers).get === "function") {
    raw = (headers as Headers).get("retry-after");
  } else {
    for (const [k, v] of Object.entries(headers as Record<string, string>)) {
      if (k.toLowerCase() === "retry-after") {
        raw = v;
        break;
      }
    }
  }
  if (!raw) return null;
  const sec = Number(raw);
  if (Number.isFinite(sec) && sec > 0) return Math.min(sec * 1000, 10_000);
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(delta, 10_000);
  }
  return null;
}

async function postJson(url: string, headers: Record<string, string>, payload: unknown): Promise<HttpResult> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      url,
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      data: payload,
      connectTimeout: 30_000,
      readTimeout: 180_000,
    });
    const text = typeof res.data === "string" ? res.data : JSON.stringify(res.data ?? {});
    let data: unknown = res.data;
    if (typeof res.data === "string") {
      try {
        data = JSON.parse(res.data);
      } catch {
        data = {};
      }
    }
    return {
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      data,
      text,
      retryAfterMs: parseRetryAfterMs(res.headers),
    };
  }

  const res = await nativeWebFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(180_000),
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = {};
  }
  return {
    status: res.status,
    ok: res.ok,
    data,
    text,
    retryAfterMs: parseRetryAfterMs(res.headers),
  };
}

function extractJsonText(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (cleaned.startsWith("{") || cleaned.startsWith("[")) return cleaned;
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) return cleaned.slice(start, end + 1);
  return cleaned;
}

type OpenAIChatResponse = {
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  error?: { message?: string };
};

function extractApiErrorMessage(data: unknown, fallbackText: string, status: number): string {
  if (Array.isArray(data) && data.length > 0) {
    const first = data[0] as { error?: { message?: string } };
    if (first?.error?.message) return first.error.message;
  }
  if (data && typeof data === "object" && "error" in data) {
    const err = (data as { error?: { message?: string } | string }).error;
    if (typeof err === "string" && err) return err;
    if (err && typeof err === "object" && err.message) return err.message;
  }
  return fallbackText.slice(0, 200) || `HTTP ${status}`;
}

function alternativeProvidersText(currentProvider: string): string {
  const cur = currentProvider.toLowerCase();
  const alts = ["Groq", "Gemini", "OpenRouter"].filter((name) => !cur.includes(name.toLowerCase()));
  return alts.slice(0, 2).join(" veya ");
}

/**
 * Teknik HTTP/İngilizce API hatalarını kullanıcının anlayacağı yalın Türkçe uyarılara çevirir;
 * yoğunluk veya kota durumunda başka bir ücretsiz servise geçiş önerir.
 */
export function formatFriendlyApiError(
  status: number,
  rawMsg: string,
  providerName: string,
  modelName?: string,
): string {
  const low = rawMsg.toLowerCase();
  const alts = alternativeProvidersText(providerName);

  if (
    status === 503 ||
    status === 529 ||
    /high demand|overloaded|unavailable|capacity|busy|temporarily/.test(low)
  ) {
    return `${providerName} şu an çok yoğun olduğu için yanıt veremedi. Birkaç saniye bekleyip tekrar deneyebilir veya üstteki API Ayarları'ndan ${alts} gibi başka bir ücretsiz servise geçebilirsin.`;
  }

  if (status === 429 || /rate.?limit|quota|too many requests|resource_exhausted/.test(low)) {
    return `${providerName} kullanım sınırına (hız/kota limiti) ulaştın. Kısa bir süre bekleyip tekrar deneyebilir ya da API Ayarları'ndan ${alts} gibi başka bir sağlayıcıya geçebilirsin.`;
  }

  if (status === 401 || status === 403 || /invalid.*key|incorrect api key|unauthorized|authentication|permission/.test(low)) {
    return `${providerName} API anahtarı geçersiz veya yetkisiz görünüyor. Üstteki API Ayarları'ndan anahtarını kontrol edip yeniden kaydedebilirsin.`;
  }

  if (status === 402 || /insufficient|billing|credit|balance|payment/.test(low)) {
    return `${providerName} hesabında kullanılabilir kredi kalmamış görünüyor. API Ayarları'ndan ücretsiz katman sunan ${alts} servislerinden birine geçebilirsin.`;
  }

  if (status === 404 || /model.*not found|does not exist|unknown model/.test(low)) {
    const modelPart = modelName ? ` (${modelName})` : "";
    return `Seçili model${modelPart} ${providerName} tarafında bulunamadı. Üstteki API Ayarları'ndan güncel bir model seçebilirsin.`;
  }

  if (status === 500 || status === 502 || status === 504 || /timeout|timed out|gateway/.test(low)) {
    return `${providerName} sunucusuna şu an ulaşılamıyor (geçici bağlantı sorunu). Birazdan tekrar deneyebilir veya API Ayarları'ndan ${alts} servisine geçebilirsin.`;
  }

  return `${providerName} servisinden beklenmeyen bir yanıt geldi (Kod: ${status}). Birazdan tekrar deneyebilir veya API Ayarları'ndan başka bir sağlayıcı seçebilirsin.`;
}

function formatNetworkError(err: unknown, providerName: string): AIError {
  if (err instanceof AIError || err instanceof CancelledTaskError) {
    throw err;
  }
  const msg = err instanceof Error ? err.message : String(err);
  const low = msg.toLowerCase();
  if (/timeout|timed out|abort/.test(low)) {
    return new AIError(
      `${providerName} yanıt vermekte gecikti (zaman aşımı). İnternetini kontrol edip tekrar deneyebilir veya API Ayarları'ndan başka bir servise geçebilirsin.`,
      "parse",
    );
  }
  return new AIError(
    `İnternet bağlantısı kurulamadı veya ${providerName} servisine erişilemedi. Bağlantını kontrol edip tekrar dene.`,
    "parse",
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RETRYABLE_STATUSES = new Set([429, 502, 503, 529]);
const BACKOFF_MS = [1500, 3500];

async function withRetry(runAttempt: (attempt: number) => Promise<HttpResult>): Promise<HttpResult> {
  let res = await runAttempt(0);
  for (let attempt = 1; attempt <= BACKOFF_MS.length; attempt++) {
    if (!RETRYABLE_STATUSES.has(res.status)) break;
    await wait(res.retryAfterMs ?? BACKOFF_MS[attempt - 1]);
    res = await runAttempt(attempt);
  }
  return res;
}

type FormatMode = "schema" | "json" | "plain";
type EndpointCapability = { mode: FormatMode; supportsReasoningEffort: boolean };
const capabilityCache = new Map<string, EndpointCapability>();

async function callOpenAICompat<S extends z.ZodType>(opts: {
  system?: string;
  history: ChatTurn[];
  prompt: string;
  schema: S;
  maxTokens: number;
  tier: ModelTier;
  effort?: "low" | "medium" | "high";
  task?: AITask;
}): Promise<z.infer<S>> {
  const cfg = openAISettings();
  if (!cfg.baseUrl || !cfg.model) {
    throw new AIError("API adresi ya da model adı tanımlı değil. Kurulum ekranından ekle.", "config");
  }
  if (cfg.preset !== "custom" && !cfg.key) {
    throw new AIError("API anahtarı eksik. Kurulum ekranından ekle.", "config");
  }

  const jsonSchema = z.toJSONSchema(opts.schema, { target: "draft-7" }) as Record<string, unknown>;
  const official = cfg.baseUrl.includes("api.openai.com");
  const isGemini = cfg.baseUrl.includes("generativelanguage.googleapis.com");
  const isGroq = cfg.baseUrl.includes("api.groq.com");
  const url = `${cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const headers: Record<string, string> = {};
  if (cfg.key) headers.Authorization = `Bearer ${cfg.key}`;
  if (cfg.baseUrl.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = "https://github.com/korayaclan/learngu";
    headers["X-Title"] = "Learngu CE Android";
  }

  // Hızlı görevlerde (kart ekleme, çeviri, denetçi) Gemini'de otomatik flash-lite kullan
  const primaryModel =
    isGemini && opts.tier === "fast" && cfg.model === "gemini-3.8-flash"
      ? "gemini-3.5-flash-lite"
      : cfg.model;

  // Düşünmeli modellerde gereksiz uzun akıl yürütmeyi kıs
  // (kart/çeviri ve canlı sohbet: Gemini & Groq Qwen'de "none", OpenAI & Groq GPT-OSS'de "low")
  const isLiveChat = opts.task === "coach.reply";
  const isGroqQwen = isGroq && primaryModel.startsWith("qwen/");
  const isGroqGptOss = isGroq && primaryModel.startsWith("openai/gpt-oss");
  const desiredReasoning: "none" | "low" | null =
    isGemini || isGroqQwen
      ? opts.tier === "fast" || isLiveChat
        ? "none"
        : opts.effort === "high"
          ? null
          : "low"
      : official || isGroqGptOss
        ? opts.effort === "high"
          ? null
          : "low"
        : null;

  const tokenLimit =
    opts.tier === "fast"
      ? Math.max(opts.maxTokens, 1024)
      : isLiveChat
        ? Math.max(opts.maxTokens, 1400)
        : Math.max(opts.maxTokens, 2500);

  const run = async (mode: FormatMode, modelName: string, includeReasoning: boolean) => {
    if (isAiTaskCancelled(opts.task)) throw new CancelledTaskError();
    const system =
      mode === "schema"
        ? opts.system
        : `${opts.system ?? ""}\n\nRespond ONLY with ONE valid JSON object (no markdown fences, no commentary) matching this JSON schema exactly:\n${JSON.stringify(jsonSchema)}`;
    const body: Record<string, unknown> = {
      model: modelName,
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        ...opts.history,
        { role: "user", content: opts.prompt },
      ],
      ...(official ? { max_completion_tokens: tokenLimit } : { max_tokens: tokenLimit }),
    };
    if (includeReasoning && desiredReasoning) {
      body.reasoning_effort = desiredReasoning;
    }
    if (mode === "schema") {
      body.response_format = {
        type: "json_schema",
        json_schema: { name: "response", schema: jsonSchema, strict: false },
      };
    } else if (mode === "json") {
      body.response_format = { type: "json_object" };
    }
    return postJson(url, headers, body);
  };

  const runWithModes = async (modelName: string) => {
    const cacheKey = `${cfg.baseUrl}|${modelName}`;
    const cached = capabilityCache.get(cacheKey);
    const modes: FormatMode[] = cached
      ? [cached.mode, ...((["schema", "json", "plain"] as FormatMode[]).filter((m) => m !== cached.mode))]
      : ["schema", "json", "plain"];
    let useReasoning = cached ? cached.supportsReasoningEffort : Boolean(desiredReasoning);

    let res = await run(modes[0], modelName, useReasoning);

    // Eğer model reasoning_effort parametresini reddederse (400/422) önce onu kapatıp aynı modu dene
    if ((res.status === 400 || res.status === 422) && useReasoning) {
      useReasoning = false;
      res = await run(modes[0], modelName, false);
    }

    let winningMode: FormatMode = modes[0];
    for (let i = 1; i < modes.length && (res.status === 400 || res.status === 422); i++) {
      winningMode = modes[i];
      res = await run(winningMode, modelName, useReasoning);
    }

    if (res.ok) {
      capabilityCache.set(cacheKey, { mode: winningMode, supportsReasoningEffort: useReasoning });
    }
    return res;
  };

  const providerName = MOBILE_AI_PRESETS[cfg.preset]?.shortLabel ?? "Yapay zekâ";

  // Geçici yoğunlukta (429/502/503) kademeli tekrar dene; Gemini yoğunlukta otomatik flash-lite'a düşsün
  let res: HttpResult;
  try {
    res = await withRetry((attempt) => {
      if (isAiTaskCancelled(opts.task)) throw new CancelledTaskError();
      const modelName =
        attempt > 0 && isGemini && primaryModel !== "gemini-3.5-flash-lite"
          ? "gemini-3.5-flash-lite"
          : primaryModel;
      return runWithModes(modelName);
    });
  } catch (err) {
    throw formatNetworkError(err, providerName);
  }

  const body = (res.data ?? {}) as OpenAIChatResponse;
  if (!res.ok) {
    const rawMsg = extractApiErrorMessage(res.data, res.text, res.status);
    throw new AIError(
      formatFriendlyApiError(res.status, rawMsg, providerName, primaryModel),
      res.status === 401 || res.status === 403 ? "config" : "parse",
    );
  }

  const choice = body.choices?.[0];
  if (choice?.message?.refusal) throw new AIError("Model bu isteği yanıtlamadı. Tekrar deneyebilirsin.", "refusal");
  if (choice?.finish_reason === "length") throw new AIError("Cevap yarım kaldı. Tekrar deneyebilirsin.", "max_tokens");
  const text = choice?.message?.content;
  if (!text) throw new AIError(`${providerName} boş cevap döndü. Tekrar deneyebilirsin.`, "parse");

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(text));
  } catch {
    throw new AIError(`${providerName} cevabı okunamadı. Tekrar deneyebilirsin.`, "parse");
  }
  const result = opts.schema.safeParse(parsed);
  if (!result.success) {
    throw new AIError(`${providerName} beklenen biçimde yanıt vermedi. Tekrar deneyebilirsin.`, "parse");
  }
  return result.data;
}

type AnthropicResponse = {
  content?: { type: string; text?: string }[];
  stop_reason?: string;
  error?: { message?: string };
};

async function callAnthropic<S extends z.ZodType>(opts: {
  system?: string;
  history: ChatTurn[];
  prompt: string;
  schema: S;
  model: string;
  maxTokens: number;
  task?: AITask;
}): Promise<z.infer<S>> {
  const key = anthropicKeySetting();
  if (!key) throw new AIError("Claude API anahtarı eksik. Üstteki API Ayarları'ndan ekleyebilirsin.", "config");

  const jsonSchema = z.toJSONSchema(opts.schema, { target: "draft-7" }) as Record<string, unknown>;
  const system = `${opts.system ?? ""}\n\nRespond ONLY with ONE valid JSON object (no markdown fences, no commentary) matching this JSON schema exactly:\n${JSON.stringify(jsonSchema)}`.trim();

  const messages = [
    ...opts.history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: opts.prompt },
  ];

  let res: HttpResult;
  try {
    res = await withRetry(() => {
      if (isAiTaskCancelled(opts.task)) throw new CancelledTaskError();
      return postJson(
        "https://api.anthropic.com/v1/messages",
        {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        {
          model: opts.model,
          max_tokens: Math.max(opts.maxTokens, 1024),
          system,
          messages,
        },
      );
    });
  } catch (err) {
    throw formatNetworkError(err, "Claude");
  }

  const body = (res.data ?? {}) as AnthropicResponse;
  if (!res.ok) {
    const rawMsg = body.error?.message ?? res.text.slice(0, 200) ?? `HTTP ${res.status}`;
    throw new AIError(
      formatFriendlyApiError(res.status, rawMsg, "Claude", opts.model),
      res.status === 401 || res.status === 403 ? "config" : "parse",
    );
  }
  if (body.stop_reason === "refusal") throw new AIError("Model bu isteği yanıtlamadı. Tekrar deneyebilirsin.", "refusal");
  if (body.stop_reason === "max_tokens") throw new AIError("Cevap yarım kaldı. Tekrar deneyebilirsin.", "max_tokens");

  const text = body.content?.find((b) => b.type === "text")?.text ?? "";
  if (!text) throw new AIError("Claude boş cevap döndü. Tekrar deneyebilirsin.", "parse");

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(text));
  } catch {
    throw new AIError("Claude cevabı okunamadı. Tekrar deneyebilirsin.", "parse");
  }
  const result = opts.schema.safeParse(parsed);
  if (!result.success) throw new AIError("Claude beklenen biçimde yanıt vermedi. Tekrar deneyebilirsin.", "parse");
  return result.data;
}

export async function callAITracked<S extends z.ZodType>(
  prompt: string,
  schema: S,
  options: CallAIOptions = {},
): Promise<{ data: z.infer<S>; callId: number | null }> {
  if (isAiTaskCancelled(options.task)) {
    throw new CancelledTaskError();
  }
  const provider = getProvider();
  const tier = options.model ?? "fast";
  const settings = readSettings();
  const openAiCfg = openAISettings();
  const isGeminiFast =
    provider !== "anthropic" &&
    tier === "fast" &&
    openAiCfg.baseUrl.includes("generativelanguage.googleapis.com") &&
    openAiCfg.model === "gemini-3.8-flash";
  const modelId =
    provider === "anthropic"
      ? (tier === "smart" ? settings.anthropicModelSmart : settings.anthropicModelFast) || MODELS[tier]
      : isGeminiFast
        ? "gemini-3.5-flash-lite"
        : openAiCfg.model || "unknown";
  const history = options.history ?? [];
  const maxTokens = options.maxTokens ?? 1024;
  const started = Date.now();

  try {
    const data =
      provider === "anthropic"
        ? await callAnthropic({
            system: options.system,
            history,
            prompt,
            schema,
            model: modelId,
            maxTokens,
            task: options.task,
          })
        : await callOpenAICompat({
            system: options.system,
            history,
            prompt,
            schema,
            maxTokens,
            tier,
            effort: options.effort,
            task: options.task,
          });
    const callId = await logCall({
      task: options.task ?? "other",
      provider,
      model: modelId,
      system: options.system,
      history,
      prompt,
      output: data,
      latencyMs: Date.now() - started,
    });
    return { data, callId };
  } catch (err) {
    if (!(err instanceof CancelledTaskError)) {
      await logCall({
        task: options.task ?? "other",
        provider,
        model: modelId,
        system: options.system,
        history,
        prompt,
        error: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - started,
      });
    }
    throw err;
  }
}

export async function callAI<S extends z.ZodType>(
  prompt: string,
  schema: S,
  options: CallAIOptions = {},
): Promise<z.infer<S>> {
  return (await callAITracked(prompt, schema, options)).data;
}

/** Kurulum ekranında bağlantı testi için küçük bir JSON ping çağrısı. */
export async function testAIConnection(): Promise<{ ok: true; latencyMs: number; model: string }> {
  const started = Date.now();
  const PingSchema = z.object({ ok: z.boolean() });
  await callAI('Reply with {"ok": true}.', PingSchema, {
    system: "You are a connectivity test. Reply only with JSON.",
    model: "fast",
    maxTokens: 64,
    task: "other",
  });
  const provider = getProvider();
  const settings = readSettings();
  const model =
    provider === "anthropic"
      ? settings.anthropicModelFast || settings.anthropicModelSmart || MODELS.fast
      : openAISettings().model;
  return { ok: true, latencyMs: Date.now() - started, model };
}
