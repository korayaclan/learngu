/**
 * Android/mobil uygulama ayarları (localStorage üzerinde saklanır).
 * Masaüstündeki lib/settings.ts ile aynı okuma/yazma sözleşmesini uygular;
 * mobilde yerel GGUF modeli olmadığı için varsayılan sağlayıcı bulut API'dir ("openai" uyumlu veya "anthropic").
 */

const SETTINGS_KEY = "learngu.settings.v1";

export type MobileOpenAIPreset = "gemini" | "openai" | "openrouter" | "groq" | "custom";

export const MOBILE_AI_PRESETS = {
  gemini: {
    label: "Gemini (Google)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    keyUrl: "aistudio.google.com/apikey",
    freeTier: true,
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
    keyUrl: "openrouter.ai/keys",
    freeTier: true,
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    keyUrl: "console.groq.com/keys",
    freeTier: true,
  },
  openai: {
    label: "ChatGPT (OpenAI)",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    keyUrl: "platform.openai.com/api-keys",
    freeTier: false,
  },
  custom: {
    label: "Özel OpenAI Uyumlu",
    baseUrl: "",
    model: "",
    keyUrl: "",
    freeTier: false,
  },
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

export function aiProviderSetting(): "local" | "anthropic" | "openai" {
  const p = readSettings().provider;
  if (p === "anthropic" || p === "openai") return p;
  return "openai";
}

export function openAISettings() {
  const s = readSettings();
  const preset = s.openaiPreset ?? "gemini";
  const presetDef = MOBILE_AI_PRESETS[preset] ?? MOBILE_AI_PRESETS.custom;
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
    // Özel sunucular (ör. LAN Ollama) anahtarsız çalışabilir, ancak bulut sağlayıcılar anahtar ister
    if (!o.baseUrl || !o.model) return true;
    if (o.preset !== "custom" && !o.key) return true;
    return false;
  }
  return true;
}
