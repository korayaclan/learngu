import { beforeEach, describe, expect, it, vi } from "vitest";

const nativeState = {
  isNative: false,
  secrets: {} as { anthropicKey?: string; openaiKey?: string },
};

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => nativeState.isNative,
  },
  CapacitorHttp: {
    request: vi.fn(),
  },
  registerPlugin: () => ({
    getSecureSecrets: vi.fn(async () => ({ ...nativeState.secrets })),
    setSecureSecrets: vi.fn(async (s: { anthropicKey?: string; openaiKey?: string }) => {
      nativeState.secrets = { ...s };
    }),
    clearSecureSecrets: vi.fn(async () => {
      nativeState.secrets = {};
    }),
  }),
}));

import {
  __resetSettingsCacheForTest,
  activeProviderLabel,
  clearAISettings,
  initSettings,
  needsSetup,
  openAISettings,
  readSettings,
  writeSettings,
} from "../settings";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

beforeEach(() => {
  nativeState.isNative = false;
  nativeState.secrets = {};
  Object.defineProperty(globalThis, "localStorage", {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
  __resetSettingsCacheForTest();
});

describe("mobile settings & Keystore secret isolation", () => {
  it("reports needsSetup=true when no API key is configured and updates activeProviderLabel", () => {
    expect(needsSetup()).toBe(true);
    expect(activeProviderLabel()).toBeNull();

    writeSettings({
      provider: "openai",
      openaiPreset: "gemini",
      openaiBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      openaiModel: "gemini-3.8-flash",
      openaiKey: "AIza-test-key",
    });

    expect(needsSetup()).toBe(false);
    expect(activeProviderLabel()).toBe("Gemini");
    expect(openAISettings().key).toBe("AIza-test-key");

    clearAISettings();
    expect(needsSetup()).toBe(true);
    expect(activeProviderLabel()).toBeNull();
  });

  it("strips API keys from localStorage and migrates legacy plaintext keys into native Keystore", async () => {
    nativeState.isNative = true;
    localStorage.setItem(
      "learngu.settings.v1",
      JSON.stringify({
        provider: "openai",
        openaiPreset: "groq",
        openaiModel: "llama-3.3-70b-versatile",
        openaiKey: "gsk_legacy_plaintext",
      }),
    );

    await initSettings();

    // Anahtar bellekte kullanılabilir olmalı ve native Keystore'a taşınmış olmalı
    expect(readSettings().openaiKey).toBe("gsk_legacy_plaintext");
    expect(nativeState.secrets.openaiKey).toBe("gsk_legacy_plaintext");

    // localStorage'dan düz metin anahtar silinmiş olmalı
    const storedRaw = JSON.parse(localStorage.getItem("learngu.settings.v1") || "{}");
    expect(storedRaw.openaiKey).toBeUndefined();
    expect(storedRaw.openaiPreset).toBe("groq");

    // Yeni yazılan Claude anahtarı da localStorage'a düz metin düşmemeli
    writeSettings({ provider: "anthropic", anthropicKey: "sk-ant-secret" });
    const afterWrite = JSON.parse(localStorage.getItem("learngu.settings.v1") || "{}");
    expect(afterWrite.anthropicKey).toBeUndefined();
    expect(afterWrite.provider).toBe("anthropic");
    expect(activeProviderLabel()).toBe("Claude");
  });
});
