/**
 * Android/mobil uygulama ayarları (localStorage üzerinde saklanır).
 * Güncel (Aralık 2026) bulut AI API sağlayıcıları ve model kimlikleriyle uyumludur.
 */

const SETTINGS_KEY = "learngu.settings.v1";

export type MobileOpenAIPreset =
  | "gemini"
  | "openrouter"
  | "groq"
  | "openai"
  | "deepseek"
  | "mistral"
  | "custom";

export type PresetConfig = {
  label: string;
  shortLabel: string;
  baseUrl: string;
  model: string;
  models: readonly string[];
  keyUrl: string;
  freeTier: boolean;
  badgeTr: string;
  badgeEn: string;
};

export const MOBILE_AI_PRESETS: Record<MobileOpenAIPreset, PresetConfig> = {
  gemini: {
    label: "Gemini (Google)",
    shortLabel: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.8-flash",
    models: ["gemini-3.8-flash", "gemini-3.5-flash-lite"],
    keyUrl: "aistudio.google.com/apikey",
    freeTier: true,
    badgeTr: "Ücretsiz katman",
    badgeEn: "Free tier",
  },
  openrouter: {
    label: "OpenRouter",
    shortLabel: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    models: ["openrouter/free", "google/gemini-3.8-flash", "deepseek/deepseek-v4.1-flash"],
    keyUrl: "openrouter.ai/keys",
    freeTier: true,
    badgeTr: "Ücretsiz router",
    badgeEn: "Free router",
  },
  groq: {
    label: "Groq",
    shortLabel: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    models: ["llama-3.3-70b-versatile", "meta-llama/llama-4-scout-17b-16e-instruct"],
    keyUrl: "console.groq.com/keys",
    freeTier: true,
    badgeTr: "Ücretsiz · Çok hızlı",
    badgeEn: "Free · Ultra fast",
  },
  openai: {
    label: "ChatGPT (OpenAI)",
    shortLabel: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.4-mini",
    models: ["gpt-5.4-mini", "gpt-5-mini", "gpt-4.1-mini"],
    keyUrl: "platform.openai.com/api-keys",
    freeTier: false,
    badgeTr: "Ücretli",
    badgeEn: "Paid",
  },
  deepseek: {
    label: "DeepSeek",
    shortLabel: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-flash",
    models: ["deepseek-flash", "deepseek-v4-pro"],
    keyUrl: "platform.deepseek.com",
    freeTier: false,
    badgeTr: "Düşük maliyet",
    badgeEn: "Low cost",
  },
  mistral: {
    label: "Mistral",
    shortLabel: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-small-latest",
    models: ["mistral-small-latest", "mistral-large-latest"],
    keyUrl: "console.mistral.ai",
    freeTier: false,
    badgeTr: "Ön ödemeli",
    badgeEn: "Prepaid",
  },
  custom: {
    label: "Özel OpenAI Uyumlu",
    shortLabel: "Özel API",
    baseUrl: "",
    model: "",
    models: [],
    keyUrl: "",
    freeTier: false,
    badgeTr: "GitHub Models / Cerebras / Ollama",
    badgeEn: "GitHub Models / Cerebras / Ollama",
  },
};

export const ANTHROPIC_MODELS = {
  fast: "claude-haiku-5-5",
  smart: "claude-sonnet-5-5",
  options: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-sonnet-4-6"],
} as const;

export type Settings = {
  provider?: "local" | "anthropic" | "openai";
  localModelPath?: string;
  anthropicKey?: string;
  anthropicModelFast?: string;
  anthropicModelSmart?: string;
  openaiPreset?: MobileOpenAIPreset;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiKey?: string;
};

export function readSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? (JSON.parse(raw) as Settings) : {};
  } catch {
    return {};
  }
}

export function writeSettings(patch: Settings): Settings {
  const next = { ...readSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function clearAISettings(): Settings {
  const next: Settings = {};
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function aiProviderSetting(): "local" | "anthropic" | "openai" {
  const p = readSettings().provider;
  if (p === "anthropic" || p === "openai") return p;
  return "openai";
}

export function openAISettings() {
  const s = readSettings();
  const preset: MobileOpenAIPreset =
    s.openaiPreset && s.openaiPreset in MOBILE_AI_PRESETS ? s.openaiPreset : "gemini";
  const presetDef = MOBILE_AI_PRESETS[preset];
  return {
    preset,
    baseUrl: s.openaiBaseUrl || presetDef.baseUrl || "",
    model: s.openaiModel || presetDef.model || "",
    key: s.openaiKey || "",
  };
}

export function localModelPathSetting(): string | undefined {
  return undefined;
}

export function anthropicKeySetting(): string | undefined {
  return readSettings().anthropicKey || undefined;
}

export function needsSetup(): boolean {
  const provider = aiProviderSetting();
  if (provider === "anthropic") return !anthropicKeySetting();
  if (provider === "openai") {
    const o = openAISettings();
    if (!o.baseUrl || !o.model) return true;
    if (o.preset !== "custom" && !o.key) return true;
    return false;
  }
  return true;
}

/** Üst çubukta gösterilecek kısa sağlayıcı etiketi (API yoksa null). */
export function activeProviderLabel(): string | null {
  if (needsSetup()) return null;
  if (aiProviderSetting() === "anthropic") return "Claude";
  const o = openAISettings();
  return MOBILE_AI_PRESETS[o.preset]?.shortLabel ?? "API";
}
