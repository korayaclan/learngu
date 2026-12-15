import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useT } from "@/components/i18n-provider";
import { Logo } from "@/components/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { LANGUAGES } from "@/lib/languages";
import { exportDatabaseSnapshot, importDatabaseSnapshot } from "../engine/db";
import { MOBILE_AI_PRESETS, type MobileOpenAIPreset } from "../engine/settings";

type MobileSetupState = {
  needsSetup: boolean;
  provider: "local" | "anthropic" | "openai";
  api: { preset: MobileOpenAIPreset; baseUrl: string; model: string; hasKey: boolean };
  hasAnthropicKey: boolean;
  nativeLanguage: string | null;
  guessedLanguage: string;
};

type ProviderTab = MobileOpenAIPreset | "anthropic";

const THEME_KEY = "learngu.theme";
type ThemeMode = "system" | "light" | "dark";

export function applyTheme(mode: ThemeMode) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "system" && prefersDark);
  root.classList.toggle("dark", isDark);
}

export function initTheme() {
  const saved = (localStorage.getItem(THEME_KEY) as ThemeMode | null) ?? "system";
  applyTheme(saved);
}

/**
 * Android bağımsız kurulum ekranı:
 * - Ana dil seçimi
 * - Bulut Yapay Zekâ API yapılandırması (Gemini, OpenRouter, Groq, OpenAI, Claude, Özel OpenAI Uyumlu)
 * - Bağlantı testi
 * - Tema (Sistem / Açık / Koyu)
 * - JSON yedek dışa / içe aktarma
 */
export function SetupPage() {
  const t = useT().setup;
  const locale = useLocale();
  const isTr = locale === "tr";
  const router = useRouter();

  const [state, setState] = useState<MobileSetupState | null>(null);
  const [tab, setTab] = useState<ProviderTab>("gemini");
  const [model, setModel] = useState<string>(MOBILE_AI_PRESETS.gemini.model);
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => (localStorage.getItem(THEME_KEY) as ThemeMode | null) ?? "system");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const s = await api<MobileSetupState>("/api/setup");
      setState(s);
      if (s.provider === "anthropic") {
        setTab("anthropic");
      } else {
        setTab(s.api.preset);
        setModel(s.api.model || MOBILE_AI_PRESETS[s.api.preset].model);
        setBaseUrl(s.api.baseUrl || MOBILE_AI_PRESETS[s.api.preset].baseUrl);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function selectTab(next: ProviderTab) {
    setTab(next);
    setError(null);
    setNotice(null);
    if (next !== "anthropic") {
      const p = MOBILE_AI_PRESETS[next];
      setModel(state?.api.preset === next && state.api.model ? state.api.model : p.model);
      setBaseUrl(state?.api.preset === next && state.api.baseUrl ? state.api.baseUrl : p.baseUrl);
    }
  }

  async function saveLanguage(code: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await api<MobileSetupState>("/api/setup", {
        method: "POST",
        body: JSON.stringify({ action: "language", code }),
      });
      setState(next);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveProvider(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload =
        tab === "anthropic"
          ? { action: "anthropic", key: apiKey.trim() }
          : { action: "openai", preset: tab, baseUrl: baseUrl.trim(), model: model.trim(), key: apiKey.trim() };
      const next = await api<MobileSetupState>("/api/setup", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setState(next);
      setApiKey("");
      setNotice(isTr ? "Ayarlar kaydedildi." : "Settings saved.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runTest() {
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ ok: boolean; latencyMs: number; model: string }>("/api/setup", {
        method: "POST",
        body: JSON.stringify({ action: "test" }),
      });
      setNotice(
        isTr
          ? `Bağlantı başarılı! (${res.model} · ${(res.latencyMs / 1000).toFixed(1)} sn)`
          : `Connection successful! (${res.model} · ${(res.latencyMs / 1000).toFixed(1)}s)`,
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTesting(false);
    }
  }

  async function handleExport() {
    try {
      const snapshot = await exportDatabaseSnapshot();
      const blob = new Blob([snapshot], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `learngu-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(isTr ? "Yedek dosyası indirildi." : "Backup file downloaded.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleImport(file: File) {
    try {
      const text = await file.text();
      await importDatabaseSnapshot(text);
      setNotice(isTr ? "Yedek geri yüklendi." : "Backup restored.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function changeTheme(mode: ThemeMode) {
    setTheme(mode);
    localStorage.setItem(THEME_KEY, mode);
    applyTheme(mode);
  }

  const ready = Boolean(state && !state.needsSetup);
  const presetInfo = tab === "anthropic" ? null : MOBILE_AI_PRESETS[tab];
  const hasSavedKey =
    tab === "anthropic"
      ? Boolean(state?.hasAnthropicKey)
      : Boolean(state?.provider === "openai" && state.api.preset === tab && state.api.hasKey);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-4 pb-10 sm:p-6">
      <section className="brand-glow -mx-4 -mt-4 flex flex-col gap-3 px-4 pt-8 pb-2 sm:-mx-6 sm:-mt-6 sm:rounded-b-3xl sm:px-6">
        <Logo markClassName="size-8" />
        <h1 className="text-3xl font-extrabold">{ready ? t.titleSettings : t.titleWelcome}</h1>
        <p className="text-muted-foreground text-sm">
          {isTr
            ? "Android'de tamamen bağımsız çalışır: tüm profil, kart ve ders verilerin telefonunda saklanır. Yapay zekâ için bir bulut API anahtarı (ör. ücretsiz Gemini) bağlaman yeterli."
            : "Runs standalone on Android: all profiles, cards and lessons stay on your phone. Connect any cloud AI API key (e.g. free-tier Gemini) to start."}
        </p>
      </section>

      {error && (
        <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-xl border px-3 py-2 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="border-success/40 bg-success/10 text-foreground rounded-xl border px-3 py-2 text-sm">
          {notice}
        </div>
      )}

      {ready && (
        <Card className="ring-primary/40 ring-2">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <p className="font-semibold">
                {t.ready}{" "}
                {state!.provider === "anthropic" ? t.readyClaude : t.readyApi(state!.api.model)}
              </p>
              <p className="text-muted-foreground text-xs">
                {isTr ? "Konuşma, ders, okuma ve kelime kartları hazır." : "Speaking, lessons, reading and cards are ready."}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={runTest} disabled={testing}>
                {testing ? (isTr ? "Test ediliyor…" : "Testing…") : isTr ? "Bağlantıyı test et" : "Test"}
              </Button>
              <Link href="/" className={buttonVariants({ size: "sm" })}>
                {t.start}
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {state && (
        <Card>
          <CardContent className="flex flex-col gap-2">
            <label htmlFor="native-language" className="font-semibold">
              🌍 {t.languageTitle}
            </label>
            <select
              id="native-language"
              value={state.nativeLanguage ?? state.guessedLanguage}
              onChange={(e) => void saveLanguage(e.target.value)}
              disabled={busy}
              className="border-input bg-background h-10 rounded-lg border px-3 text-base"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native} — {l.name}
                </option>
              ))}
            </select>
            <p className="text-muted-foreground text-xs">{t.languageHelp}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div>
            <h2 className="font-semibold">🤖 {isTr ? "Yapay Zekâ Sağlayıcısı" : "AI Provider"}</h2>
            <p className="text-muted-foreground text-xs">
              {isTr
                ? "API anahtarın yalnızca telefonunda saklanır ve doğrudan seçtiğin sağlayıcıya gönderilir."
                : "Your API key stays on your phone and is sent only to your chosen provider."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(["gemini", "openrouter", "groq", "openai", "anthropic", "custom"] as ProviderTab[]).map((id) => {
              const label = id === "anthropic" ? "Claude (Anthropic)" : MOBILE_AI_PRESETS[id].label;
              return (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={tab === id ? "default" : "outline"}
                  onClick={() => selectTab(id)}
                >
                  {label}
                </Button>
              );
            })}
          </div>

          <form className="flex flex-col gap-3" onSubmit={saveProvider}>
            {tab === "custom" && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium" htmlFor="ai-baseurl">
                  {t.apiBaseUrl}
                </label>
                <Input
                  id="ai-baseurl"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://openrouter.ai/api/v1"
                  spellCheck={false}
                />
              </div>
            )}

            {tab !== "anthropic" && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium" htmlFor="ai-model">
                  {t.apiModel}
                </label>
                <Input
                  id="ai-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={presetInfo?.model || "gemini-2.5-flash"}
                  spellCheck={false}
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium" htmlFor="ai-key">
                {t.apiKey}
              </label>
              <Input
                id="ai-key"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  hasSavedKey
                    ? t.apiKeySaved
                    : tab === "anthropic"
                      ? "sk-ant-…"
                      : tab === "gemini"
                        ? "AIza…"
                        : "sk-…"
                }
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {presetInfo?.keyUrl && (
              <p className="text-muted-foreground text-xs">
                {isTr ? `Anahtar almak için: ${presetInfo.keyUrl}` : `Get a key at: ${presetInfo.keyUrl}`}
                {presetInfo.freeTier && (isTr ? " (ücretsiz katman mevcut)" : " (free tier available)")}
              </p>
            )}
            {tab === "anthropic" && (
              <p className="text-muted-foreground text-xs">
                {isTr ? "Anahtar almak için: console.anthropic.com" : "Get a key at: console.anthropic.com"}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                disabled={
                  busy ||
                  (tab === "anthropic"
                    ? !apiKey.trim()
                    : !model.trim() || (tab === "custom" ? !baseUrl.trim() : !apiKey.trim() && !hasSavedKey))
                }
              >
                {t.save}
              </Button>
              {ready && (
                <Button type="button" variant="outline" onClick={runTest} disabled={testing}>
                  {testing ? (isTr ? "Test ediliyor…" : "Testing…") : isTr ? "Bağlantıyı test et" : "Test connection"}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <h2 className="font-semibold">🎨 {isTr ? "Görünüm" : "Appearance"}</h2>
          <div className="flex gap-2">
            {(
              [
                ["system", isTr ? "Sistem" : "System"],
                ["light", isTr ? "Açık" : "Light"],
                ["dark", isTr ? "Koyu" : "Dark"],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={theme === id ? "default" : "outline"}
                onClick={() => changeTheme(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">💾 {isTr ? "Veri Yedeği" : "Data Backup"}</h2>
            <p className="text-muted-foreground text-xs">
              {isTr
                ? "Profillerini, kelime kartlarını ve ilerlemeni JSON dosyası olarak yedekleyip geri yükleyebilirsin."
                : "Export and restore your profiles, flashcards and progress as a JSON file."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleExport}>
              {isTr ? "Yedeği dışa aktar" : "Export backup"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              {isTr ? "Yedekten geri yükle" : "Import backup"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImport(file);
                e.target.value = "";
              }}
            />
          </div>
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-center text-xs">
        <Link href="/profiles" className="underline">
          {isTr ? "Profilleri yönet" : "Manage profiles"}
        </Link>{" "}
        · Learngu Android (GNU AGPL-3.0)
      </p>
    </main>
  );
}
