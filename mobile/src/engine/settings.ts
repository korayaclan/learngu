import { Capacitor } from "@capacitor/core";
import { clearNativeSecureSecrets, getNativeSecureSecrets, setNativeSecureSecrets } from "./updater";

/**
 * Android/mobil uygulama ayarları (API anahtarları native Android'de Keystore ile şifrelenir;
 * hassas olmayan tercihler localStorage üzerinde saklanır).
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
  groq: {
    label: "Groq",
    shortLabel: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "qwen/qwen3.8-27b",
    models: ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"],
    keyUrl: "console.groq.com/keys",
    freeTier: true,
    badgeTr: "Önerilen · Ücretsiz · Çok hızlı",
    badgeEn: "Recommended · Free · Ultra fast",
  },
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
    models: ["openrouter/free", "google/gemma-4-31b-it:free"],
    keyUrl: "openrouter.ai/keys",
    freeTier: true,
    badgeTr: "Ücretsiz · Otomatik yönlendirici",
    badgeEn: "Free · Auto free router",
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
    badgeTr: "Cerebras / Cloudflare / Ollama",
    badgeEn: "Cerebras / Cloudflare / Ollama",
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

let memorySettings: Settings | null = null;

function readRawLocalStorage(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? (JSON.parse(raw) as Settings) : {};
  } catch {
    return {};
  }
}

function stripSecrets(s: Settings): Settings {
  const { anthropicKey: _a, openaiKey: _o, ...rest } = s;
  return rest;
}

/**
 * Uygulama açılışında Android Keystore'daki şifreli API anahtarlarını belleğe yükler.
 * Eski sürümden kalan düz metin anahtar varsa otomatik şifreli depoya taşır ve localStorage'dan siler.
 */
export async function initSettings(): Promise<void> {
  const local = readRawLocalStorage();
  if (!Capacitor.isNativePlatform()) {
    memorySettings = local;
    return;
  }

  const nativeSecrets = (await getNativeSecureSecrets()) ?? {};
  const merged: Settings = {
    ...local,
    ...(nativeSecrets.anthropicKey ? { anthropicKey: nativeSecrets.anthropicKey } : {}),
    ...(nativeSecrets.openaiKey ? { openaiKey: nativeSecrets.openaiKey } : {}),
  };

  // Eski sürümden localStorage'da düz metin anahtar kaldıysa şifreli depoya taşı ve temizle
  const hadPlaintext = Boolean(local.anthropicKey || local.openaiKey);
  if (hadPlaintext) {
    const ok = await setNativeSecureSecrets({
      anthropicKey: merged.anthropicKey,
      openaiKey: merged.openaiKey,
    });
    if (ok) {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(stripSecrets(merged)));
      } catch {
        // yoksay
      }
    }
  }

  memorySettings = merged;
}

/** Testler için bellek içi ayar önbelleğini sıfırlar. */
export function __resetSettingsCacheForTest() {
  memorySettings = null;
}

export function readSettings(): Settings {
  if (memorySettings) return memorySettings;
  memorySettings = readRawLocalStorage();
  return memorySettings;
}

export function writeSettings(patch: Settings): Settings {
  const next = { ...readSettings(), ...patch };
  memorySettings = next;
  if (Capacitor.isNativePlatform()) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(stripSecrets(next)));
    } catch {
      // yoksay
    }
    void setNativeSecureSecrets({
      anthropicKey: next.anthropicKey,
      openaiKey: next.openaiKey,
    });
  } else {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // yoksay
    }
  }
  return next;
}

export function clearAISettings(): Settings {
  const next: Settings = {};
  memorySettings = next;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // yoksay
  }
  if (Capacitor.isNativePlatform()) {
    void clearNativeSecureSecrets();
  }
  return next;
}

export function aiProviderSetting(): "local" | "anthropic" | "openai" {
  const p = readSettings().provider;
  if (p === "anthropic" || p === "openai") return p;
  return "openai";
}

const RETIRED_GROQ_MODELS = new Set([
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "qwen/qwen3-32b",
]);

export function openAISettings() {
  const s = readSettings();
  const preset: MobileOpenAIPreset =
    s.openaiPreset && s.openaiPreset in MOBILE_AI_PRESETS ? s.openaiPreset : "groq";
  const presetDef = MOBILE_AI_PRESETS[preset];
  const rawModel = s.openaiModel || presetDef.model || "";
  const model = preset === "groq" && RETIRED_GROQ_MODELS.has(rawModel) ? presetDef.model : rawModel;
  return {
    preset,
    baseUrl: s.openaiBaseUrl || presetDef.baseUrl || "",
    model,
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
