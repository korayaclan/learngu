import "server-only";
import fs from "node:fs";
import os from "node:os";
import { getSharedLlama } from "@/lib/ai-local";
import { OPENAI_PRESETS } from "@/lib/ai-openai";
import { MODELS_DIR, aiProviderSetting, localModelPathSetting, needsSetup, openAISettings, writeSettings } from "@/lib/settings";
import { prepareTTS } from "@/lib/tts";
import { UserError } from "@/lib/user-error";

/**
 * İlk açılış kurulumu: ekran kartına uygun yerel modeli indir (ya da Claude API anahtarı gir),
 * sonra ses modelini (Kokoro) hazırla. İndirme sunucuda arka planda sürer; ekran ilerlemeyi sorar.
 */

export const MODEL_CHOICES = [
  {
    id: "qwen3-8b",
    label: "Qwen3 8B",
    description: "En iyi kalite. 8 GB ve üstü ekran kartı belleği önerilir.",
    uri: "hf:Qwen/Qwen3-8B-GGUF/Qwen3-8B-Q4_K_M.gguf",
    file: "Qwen3-8B-Q4_K_M.gguf",
    sizeGB: 5.0,
    minMemoryGB: 7,
  },
  {
    id: "qwen3-4b",
    label: "Qwen3 4B",
    description: "Daha hafif ve hızlı; zayıf ekran kartı ya da ekran kartı olmayan bilgisayarlar için.",
    uri: "hf:Qwen/Qwen3-4B-GGUF/Qwen3-4B-Q4_K_M.gguf",
    file: "Qwen3-4B-Q4_K_M.gguf",
    sizeGB: 2.5,
    minMemoryGB: 0,
  },
] as const;

export type ModelChoiceId = (typeof MODEL_CHOICES)[number]["id"];

export type DownloadState = {
  status: "idle" | "downloading" | "voice" | "done" | "error" | "canceled";
  modelId?: ModelChoiceId;
  downloadedBytes: number;
  totalBytes: number;
  /** saniye */
  etaSeconds?: number;
  error?: string;
};

type Running = { state: DownloadState; cancel?: () => Promise<void> };
const g = globalThis as unknown as { learnguSetup?: Running };
const running = (): Running => (g.learnguSetup ??= { state: { status: "idle", downloadedBytes: 0, totalBytes: 0 } });

const GB = 1024 ** 3;

export async function getHardware() {
  const ramGB = os.totalmem() / GB;
  try {
    const llama = await getSharedLlama();
    const vram = await llama.getVramState();
    const gpu = llama.gpu || null;
    // Ekran kartı yoksa model sistem belleğinde (yavaş) çalışır
    const memoryGB = gpu ? vram.total / GB : 0;
    const recommended: ModelChoiceId = gpu && memoryGB >= 7 ? "qwen3-8b" : "qwen3-4b";
    return { gpu, vramGB: Math.round(memoryGB * 10) / 10, ramGB: Math.round(ramGB), recommended };
  } catch (err) {
    console.warn("[setup] ekran kartı algılanamadı:", (err as Error).message);
    return { gpu: null, vramGB: 0, ramGB: Math.round(ramGB), recommended: "qwen3-4b" as ModelChoiceId };
  }
}

export async function getSetupState() {
  const modelPath = localModelPathSetting();
  return {
    needsSetup: needsSetup(),
    provider: aiProviderSetting(),
    api: (() => {
      const o = openAISettings();
      return { preset: o.preset, baseUrl: o.baseUrl, model: o.model, hasKey: Boolean(o.key) };
    })(),
    modelFile: modelPath ? modelPath.split(/[\\/]/).pop() : null,
    hardware: await getHardware(),
    choices: MODEL_CHOICES,
    download: running().state,
  };
}

/** Modeli arka planda indirmeye başla (zaten iniyorsa bir şey yapma). */
export async function startModelDownload(id: ModelChoiceId) {
  const choice = MODEL_CHOICES.find((c) => c.id === id);
  if (!choice) throw new Error("Bilinmeyen model");
  const r = running();
  if (r.state.status === "downloading" || r.state.status === "voice") return r.state;

  r.state = { status: "downloading", modelId: id, downloadedBytes: 0, totalBytes: choice.sizeGB * GB };

  // İndirme başlayamazsa (paket yüklenemedi, klasör yazılamadı, sunucuya ulaşılamadı) durumu hataya
  // çevir: yoksa ekran sonsuza dek "indiriliyor"da kalır ve yeni deneme de engellenir.
  let downloader: Awaited<ReturnType<typeof import("node-llama-cpp").createModelDownloader>>;
  try {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
    const { createModelDownloader } = await import("node-llama-cpp");
    downloader = await createModelDownloader({
      modelUri: choice.uri,
      dirPath: MODELS_DIR,
      deleteTempFileOnCancel: false, // yarıda kalırsa kaldığı yerden devam etsin
      onProgress: ({ totalSize, downloadedSize, estimatedTimeLeft }) => {
        if (r.state.status !== "downloading") return;
        r.state = {
          ...r.state,
          downloadedBytes: downloadedSize,
          totalBytes: totalSize || r.state.totalBytes,
          etaSeconds: Number.isFinite(estimatedTimeLeft) ? Math.round(estimatedTimeLeft / 1000) : undefined,
        };
      },
    });
  } catch (err) {
    console.error("[setup] indirme başlatılamadı:", err);
    r.state = { ...r.state, status: "error", error: (err as Error).message };
    return r.state;
  }
  r.cancel = () => downloader.cancel();

  void (async () => {
    try {
      const modelPath = await downloader.download();
      writeSettings({ provider: "local", localModelPath: modelPath });
      r.state = { ...r.state, status: "voice", downloadedBytes: r.state.totalBytes };
      await prepareTTS().catch((err) => console.warn("[setup] ses modeli hazırlanamadı:", err));
      r.state = { ...r.state, status: "done" };
    } catch (err) {
      if (r.state.status === "canceled") return;
      console.error("[setup] indirme hatası:", err);
      r.state = { ...r.state, status: "error", error: (err as Error).message };
    } finally {
      r.cancel = undefined;
    }
  })();
  return r.state;
}

export async function cancelModelDownload() {
  const r = running();
  if (r.state.status !== "downloading") return r.state;
  r.state = { ...r.state, status: "canceled" };
  await r.cancel?.().catch(() => undefined);
  return r.state;
}

/** Kendi GGUF dosyasını kullan. */
export function setLocalModelFile(filePath: string) {
  const p = filePath.trim().replace(/^"|"$/g, "");
  if (!p.toLowerCase().endsWith(".gguf") || !fs.existsSync(p)) {
    throw new UserError("fileNotGguf");
  }
  writeSettings({ provider: "local", localModelPath: p });
}

/** Claude API anahtarını kaydet ve sağlayıcıyı Claude yap. */
export function setAnthropicKey(key: string) {
  const k = key.trim();
  if (!/^sk-ant-[\w-]{20,}$/.test(k)) throw new UserError("notClaudeKey");
  writeSettings({ provider: "anthropic", anthropicKey: k });
}

/** OpenAI uyumlu API (ChatGPT, Gemini, OpenRouter, Ollama...). Anahtar boş bırakılırsa eskisi kalır. */
export function setOpenAI(input: { preset?: string; baseUrl?: string; model?: string; key?: string }) {
  const preset = (["openai", "gemini", "custom"] as const).find((p) => p === input.preset) ?? "custom";
  const baseUrl = (preset === "custom" ? String(input.baseUrl ?? "") : OPENAI_PRESETS[preset].baseUrl).trim();
  const model = String(input.model ?? "").trim() || OPENAI_PRESETS[preset].model;
  const key = String(input.key ?? "").trim();
  if (!/^https?:\/\/\S+$/.test(baseUrl) || !model) throw new UserError("badApiConfig");
  const prev = openAISettings();
  // Hazır sağlayıcılarda anahtar zorunlu (yerel sunucularda gerekmeyebilir)
  if (preset !== "custom" && !key && !(prev.key && prev.preset === preset)) throw new UserError("badApiConfig");
  writeSettings({
    provider: "openai",
    openaiPreset: preset,
    openaiBaseUrl: baseUrl,
    openaiModel: model,
    ...(key ? { openaiKey: key } : prev.preset === preset ? {} : { openaiKey: "" }),
  });
}

/** Sağlayıcıyı tekrar yerel modele çevir (model dosyası varsa). */
export function switchToLocal() {
  writeSettings({ provider: "local" });
}
