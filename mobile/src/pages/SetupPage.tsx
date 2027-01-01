import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { useLocale, useT } from "@/components/i18n-provider";
import { Logo } from "@/components/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemedSelect } from "@/components/ui/themed-select";
import { api } from "@/lib/api-client";
import { LANGUAGES } from "@/lib/languages";
import { LEARNING_GOALS, normalizeLearningGoal, type LearningGoal } from "@/lib/learning-goal";
import { exportDatabaseSnapshot, importDatabaseSnapshot } from "../engine/db";
import { getActiveProfile } from "../engine/profile";
import { ANTHROPIC_MODELS, MOBILE_AI_PRESETS, type MobileOpenAIPreset } from "../engine/settings";
import { getEnglishAccent, setEnglishAccent, type EnglishAccent } from "../engine/study-helpers";
import { useTheme, type ThemeMode } from "../engine/theme";
import {
  checkForUpdate,
  downloadAndInstallUpdate,
  FALLBACK_VERSION_CODE,
  FALLBACK_VERSION_NAME,
  getInstalledVersion,
  retryInstallUpdate,
  shareBackupFile,
  type InstalledVersion,
  type UpdateInfo,
} from "../engine/updater";

type MobileSetupState = {
  needsSetup: boolean;
  provider: "local" | "anthropic" | "openai";
  api: { preset: MobileOpenAIPreset; baseUrl: string; model: string; hasKey: boolean };
  hasAnthropicKey: boolean;
  anthropicModel?: string;
  nativeLanguage: string | null;
  guessedLanguage: string;
};

type ProviderTab = MobileOpenAIPreset | "anthropic";

const PROVIDER_ORDER: ProviderTab[] = [
  "groq",
  "gemini",
  "openrouter",
  "openai",
  "anthropic",
  "deepseek",
  "mistral",
  "custom",
];

export function SetupPage() {
  const t = useT().setup;
  const locale = useLocale();
  const isTr = locale === "tr";
  const router = useRouter();
  const searchParams = useSearchParams();
  const { mode: theme, setMode: changeTheme } = useTheme();
  const aboutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (searchParams.get("section") === "about") {
      setTimeout(() => aboutRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    }
  }, [searchParams]);

  const [state, setState] = useState<MobileSetupState | null>(null);
  const [tab, setTab] = useState<ProviderTab>("groq");
  const [model, setModel] = useState<string>(MOBILE_AI_PRESETS.groq.model);
  const [baseUrl, setBaseUrl] = useState<string>(MOBILE_AI_PRESETS.groq.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tsvFileRef = useRef<HTMLInputElement>(null);

  // In-App Update durumu
  const [installed, setInstalled] = useState<InstalledVersion | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updatePhase, setUpdatePhase] = useState<"idle" | "downloading" | "permission" | "uptodate" | "error">("idle");
  const [updateProgress, setUpdateProgress] = useState(0);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const [learningGoal, setLearningGoal] = useState<LearningGoal>("general");
  const [requestRetention, setRequestRetention] = useState<number>(0.9);
  const [englishAccent, setEnglishAccentState] = useState<EnglishAccent>(() => getEnglishAccent());

  function handleSelectAccent(accent: EnglishAccent) {
    setEnglishAccentState(accent);
    setEnglishAccent(accent);
    setNotice(
      isTr
        ? `İngilizce telaffuz aksanı: ${accent === "en-GB" ? "İngiltere (UK)" : "ABD (US)"}`
        : `English accent set to ${accent === "en-GB" ? "British (UK)" : "American (US)"}`,
    );
  }

  useEffect(() => {
    void getInstalledVersion().then(setInstalled);
  }, []);

  useEffect(() => {
    const syncGoal = () => {
      void getActiveProfile().then((p) => {
        setLearningGoal(normalizeLearningGoal(p?.learningGoal));
        setRequestRetention(p?.requestRetention === 0.85 || p?.requestRetention === 0.93 ? p.requestRetention : 0.9);
      });
    };
    syncGoal();
    window.addEventListener("learngu:profile-changed", syncGoal);
    return () => window.removeEventListener("learngu:profile-changed", syncGoal);
  }, []);

  async function handleSelectGoal(next: LearningGoal) {
    setLearningGoal(next);
    try {
      await api("/api/profile/goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ learningGoal: next }),
      });
      window.dispatchEvent(new Event("learngu:profile-changed"));
      setNotice(isTr ? "Öğrenme hedefi güncellendi." : "Learning goal updated.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleSelectRetention(next: number) {
    setRequestRetention(next);
    try {
      await api("/api/profile/goal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestRetention: next }),
      });
      window.dispatchEvent(new Event("learngu:profile-changed"));
      setNotice(isTr ? "Tekrar yoğunluğu güncellendi." : "Retention target updated.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const load = useCallback(async () => {
    try {
      const s = await api<MobileSetupState>("/api/setup");
      setState(s);
      if (s.provider === "anthropic") {
        setTab("anthropic");
        setModel(s.anthropicModel || ANTHROPIC_MODELS.smart);
      } else {
        const preset = s.api.preset in MOBILE_AI_PRESETS ? s.api.preset : "groq";
        setTab(preset);
        setModel(s.api.model || MOBILE_AI_PRESETS[preset].model);
        setBaseUrl(s.api.baseUrl || MOBILE_AI_PRESETS[preset].baseUrl);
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
    if (next === "anthropic") {
      setModel(state?.anthropicModel || ANTHROPIC_MODELS.smart);
    } else {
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
          ? { action: "anthropic", key: apiKey.trim(), model: model.trim() }
          : { action: "openai", preset: tab, baseUrl: baseUrl.trim(), model: model.trim(), key: apiKey.trim() };
      const next = await api<MobileSetupState>("/api/setup", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setState(next);
      setApiKey("");
      setNotice(isTr ? "API ayarları kaydedildi." : "API settings saved.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function clearProvider() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await api<MobileSetupState>("/api/setup", {
        method: "POST",
        body: JSON.stringify({ action: "clear" }),
      });
      setState(next);
      setApiKey("");
      setNotice(isTr ? "API anahtarı kaldırıldı. Çevrimdışı moda geçildi." : "API key removed. Switched to offline mode.");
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

  async function handleCheckUpdate() {
    setUpdateChecking(true);
    setUpdateError(null);
    setUpdatePhase("idle");
    try {
      const res = await checkForUpdate();
      setUpdateInfo(res);
      if (!res.available) setUpdatePhase("uptodate");
    } catch (err) {
      setUpdateError((err as Error).message);
      setUpdatePhase("error");
    } finally {
      setUpdateChecking(false);
    }
  }

  async function handleDownloadUpdate() {
    if (!updateInfo) return;
    setUpdatePhase("downloading");
    setUpdateProgress(0);
    setUpdateError(null);
    try {
      const status = await downloadAndInstallUpdate(updateInfo, setUpdateProgress);
      setUpdatePhase(status === "permission_required" ? "permission" : "idle");
    } catch (err) {
      setUpdateError((err as Error).message);
      setUpdatePhase("error");
    }
  }

  async function handleRetryInstall() {
    if (!updateInfo) return;
    try {
      const status = await retryInstallUpdate(updateInfo.apkName);
      if (status === "installing") setUpdatePhase("idle");
    } catch (err) {
      setUpdateError((err as Error).message);
      setUpdatePhase("error");
    }
  }

  async function handleExport() {
    setError(null);
    setNotice(null);
    try {
      const snapshot = await exportDatabaseSnapshot();
      const fileName = `learngu-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      const shared = await shareBackupFile(
        fileName,
        snapshot,
        isTr ? "Learngu Yedeğini Kaydet / Paylaş" : "Save / Share Learngu Backup",
      );
      if (shared) {
        setNotice(
          isTr
            ? "Yedek dosyası hazırlandı — kaydetmek veya paylaşmak istediğin uygulamayı seç."
            : "Backup ready — choose an app to save or share it.",
        );
        return;
      }
      const blob = new Blob([snapshot], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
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

  async function handleExportTsv() {
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ tsv: string; count: number }>("/api/cards/tsv");
      if (!res.count) {
        setNotice(isTr ? "Dışa aktarılacak kart yok." : "No cards to export.");
        return;
      }
      const fileName = `learngu-kartlar-${new Date().toISOString().slice(0, 10)}.tsv`;
      const shared = await shareBackupFile(
        fileName,
        res.tsv,
        isTr ? "Kartları TSV Olarak Dışa Aktar" : "Export Cards as TSV",
      );
      if (shared) {
        setNotice(isTr ? `${res.count} kart TSV olarak paylaşıma hazır.` : `${res.count} cards ready to share as TSV.`);
        return;
      }
      const blob = new Blob([res.tsv], { type: "text/tab-separated-values;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(isTr ? `${res.count} kart TSV olarak indirildi.` : `${res.count} cards downloaded as TSV.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleImportTsv(file: File) {
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const res = await api<{ added: number; skipped: number }>("/api/cards/tsv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tsv: text }),
      });
      setNotice(
        isTr
          ? `TSV içe aktarıldı: ${res.added} yeni kart eklendi (${res.skipped} zaten mevcut).`
          : `TSV imported: ${res.added} added (${res.skipped} skipped).`,
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const ready = Boolean(state && !state.needsSetup);
  const presetInfo = tab === "anthropic" ? null : MOBILE_AI_PRESETS[tab];
  const quickModels: readonly string[] = tab === "anthropic" ? ANTHROPIC_MODELS.options : (presetInfo?.models ?? []);
  const hasSavedKey =
    tab === "anthropic"
      ? Boolean(state?.hasAnthropicKey)
      : Boolean(state?.provider === "openai" && state.api.preset === tab && state.api.hasKey);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-4 pb-10 sm:p-6">
      <section className="brand-glow -mx-4 -mt-4 flex flex-col gap-3 px-4 pt-6 pb-2 sm:-mx-6 sm:-mt-6 sm:rounded-b-3xl sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <Logo markClassName="size-8" />
          <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {ready
              ? isTr
                ? "← Uygulamaya dön"
                : "← Back to app"
              : isTr
                ? "API olmadan devam et →"
                : "Continue without API →"}
          </Link>
        </div>
        <h1 className="text-3xl font-extrabold">{isTr ? "API ve Ayarlar" : "API & Settings"}</h1>
        <p className="text-muted-foreground text-sm">
          {isTr
            ? "API anahtarı zorunlu değil: Kartlar (kelime = anlam), Seviye Testi, İlerleme ve Alfabe çevrimdışı çalışır. AI Ders, Okuma ve Konuşma koçu için aşağıdan ücretsiz veya ücretli bir sağlayıcı seçebilirsin."
            : "An API key is optional: Cards (word = meaning), Placement Test, Progress and Alphabet work offline. Pick a free or paid provider below for AI Lessons, Reading and Speaking Coach."}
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
                {state!.provider === "anthropic"
                  ? `Claude (${state!.anthropicModel ?? ANTHROPIC_MODELS.smart})`
                  : t.readyApi(state!.api.model)}
              </p>
              <p className="text-muted-foreground text-xs">
                {isTr ? "İstediğin zaman aşağıdan sağlayıcı veya anahtar değiştirebilirsin." : "You can switch provider or key anytime below."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={runTest} disabled={testing}>
                {testing ? (isTr ? "Test ediliyor…" : "Testing…") : isTr ? "Bağlantıyı test et" : "Test"}
              </Button>
              <Link href="/" className={`${buttonVariants({ size: "sm" })} rounded-full px-4`}>
                {t.start}
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div>
            <h2 className="font-semibold">🤖 {isTr ? "Yapay Zekâ Sağlayıcısı (Aralık 2026)" : "AI Provider (Dec 2026)"}</h2>
            <p className="text-muted-foreground text-xs">
              {isTr
                ? "Anahtarın yalnızca telefonunda saklanır. Ücretsiz ve en hızlı başlangıç için Groq (Qwen 3.8) önerilir; alternatif olarak Gemini veya OpenRouter seçebilirsin."
                : "Your key stays on your phone. Groq (Qwen 3.8) is recommended for the fastest free tier; Gemini and OpenRouter are also free alternatives."}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PROVIDER_ORDER.map((id) => {
              const label = id === "anthropic" ? "Claude (Anthropic)" : MOBILE_AI_PRESETS[id].label;
              const isFree = id !== "anthropic" && MOBILE_AI_PRESETS[id].freeTier;
              const isRecommended = id === "groq";
              return (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={tab === id ? "default" : "outline"}
                  onClick={() => selectTab(id)}
                >
                  {label}
                  {isRecommended ? (
                    <span className="ml-1.5 rounded-full bg-current/15 px-1.5 py-0.2 text-[10px] font-semibold">
                      {isTr ? "Önerilen" : "Best"}
                    </span>
                  ) : isFree ? (
                    <span className="ml-1 text-[10px] opacity-75">★</span>
                  ) : null}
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
                  placeholder="https://api.cerebras.ai/v1 · http://192.168.1.10:11434/v1"
                  spellCheck={false}
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium" htmlFor="ai-model">
                {t.apiModel}
              </label>
              {quickModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {quickModels.map((mId) => (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => setModel(mId)}
                      className={`rounded-full px-2.5 py-0.5 text-xs ring-1 transition-colors ${
                        model === mId
                          ? "bg-primary/15 text-primary ring-primary/50 font-semibold"
                          : "bg-muted/60 text-muted-foreground ring-foreground/10 hover:text-foreground"
                      }`}
                    >
                      {mId}
                    </button>
                  ))}
                </div>
              )}
              <Input
                id="ai-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={presetInfo?.model || ANTHROPIC_MODELS.smart}
                spellCheck={false}
              />
            </div>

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
                        : tab === "groq"
                          ? "gsk_…"
                          : "sk-…"
                }
                autoComplete="off"
                spellCheck={false}
              />
            </div>

            {presetInfo?.keyUrl && (
              <p className="text-muted-foreground text-xs">
                {isTr ? `Anahtar almak için: ${presetInfo.keyUrl}` : `Get a key at: ${presetInfo.keyUrl}`} ·{" "}
                <strong>{isTr ? presetInfo.badgeTr : presetInfo.badgeEn}</strong>
              </p>
            )}
            {tab === "anthropic" && (
              <p className="text-muted-foreground text-xs">
                {isTr ? "Anahtar almak için: console.anthropic.com · Ücretli" : "Get a key at: console.anthropic.com · Paid"}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                className="rounded-full px-4"
                disabled={
                  busy ||
                  (tab === "anthropic"
                    ? !apiKey.trim() && !hasSavedKey
                    : !model.trim() || (tab === "custom" ? !baseUrl.trim() : !apiKey.trim() && !hasSavedKey))
                }
              >
                {t.save}
              </Button>
              {ready && (
                <>
                  <Button type="button" variant="outline" onClick={runTest} disabled={testing}>
                    {testing ? (isTr ? "Test ediliyor…" : "Testing…") : isTr ? "Bağlantıyı test et" : "Test"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={clearProvider} disabled={busy}>
                    {isTr ? "API'yi kaldır" : "Remove API"}
                  </Button>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">🔄 {isTr ? "Uygulama Güncellemeleri" : "App Updates"}</h2>
              <p className="text-muted-foreground text-xs">
                {isTr ? "Kurulu sürüm:" : "Installed version:"}{" "}
                <strong>
                  v{installed?.versionName ?? FALLBACK_VERSION_NAME} (build {installed?.versionCode ?? FALLBACK_VERSION_CODE})
                </strong>
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCheckUpdate()}
              disabled={updateChecking || updatePhase === "downloading"}
            >
              <RefreshCw className={`size-3.5 ${updateChecking ? "animate-spin" : ""}`} />
              {updateChecking ? (isTr ? "Kontrol ediliyor…" : "Checking…") : isTr ? "Denetle" : "Check"}
            </Button>
          </div>

          {updatePhase === "uptodate" && (
            <p className="text-success text-xs font-medium">
              ✓ {isTr ? "En güncel sürümü kullanıyorsun." : "You are on the latest version."}
            </p>
          )}
          {updateError && <p className="text-destructive text-xs">{updateError}</p>}

          {updateInfo?.available && (
            <div className="bg-primary/8 ring-primary/25 flex flex-col gap-2 rounded-xl p-3 text-sm ring-1">
              <p className="font-semibold">
                {isTr ? `Yeni sürüm mevcut: v${updateInfo.latestVersion}` : `New version: v${updateInfo.latestVersion}`}
                {updateInfo.latestBuildCode > 0 && ` (build ${updateInfo.latestBuildCode})`}
                {updateInfo.apkSize > 0 && ` · ${(updateInfo.apkSize / 1024 / 1024).toFixed(1)} MB`}
              </p>
              {updateInfo.notes && (
                <p className="text-muted-foreground line-clamp-3 whitespace-pre-line text-xs">{updateInfo.notes}</p>
              )}
              {updatePhase === "downloading" ? (
                <div className="flex flex-col gap-1">
                  <div className="bg-muted h-2 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full transition-[width]"
                      style={{ width: `${updateProgress}%` }}
                    />
                  </div>
                  <p className="text-muted-foreground text-xs tabular-nums">
                    {isTr ? `APK indiriliyor… %${updateProgress}` : `Downloading APK… ${updateProgress}%`}
                  </p>
                </div>
              ) : updatePhase === "permission" ? (
                <div className="flex flex-col gap-2">
                  <p className="text-muted-foreground text-xs">
                    {isTr
                      ? "Android ayarlarından Learngu için yükleme iznini açıp aşağıdan kurulumu başlat."
                      : "Enable install permission for Learngu in Android Settings, then tap install."}
                  </p>
                  <Button size="sm" className="w-fit rounded-full" onClick={() => void handleRetryInstall()}>
                    {isTr ? "İndirilen APK'yı kur" : "Install downloaded APK"}
                  </Button>
                </div>
              ) : (
                <Button size="sm" className="w-fit rounded-full px-4" onClick={() => void handleDownloadUpdate()}>
                  <Download className="size-3.5" />
                  {isTr ? "Uygulama içinden indir ve güncelle" : "Download & update in-app"}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {state && (
        <Card>
          <CardContent className="flex flex-col gap-2">
            <label htmlFor="native-language" className="font-semibold">
              🌍 {t.languageTitle}
            </label>
            <ThemedSelect
              id="native-language"
              title={t.languageTitle}
              value={state.nativeLanguage ?? state.guessedLanguage}
              onChange={(val) => void saveLanguage(val)}
              disabled={busy}
              options={LANGUAGES.map((l) => ({
                value: l.code,
                label: l.native,
                badge: l.name,
              }))}
            />
            <p className="text-muted-foreground text-xs">{t.languageHelp}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">🎯 {isTr ? "Öğrenme Hedefi" : "Learning Goal"}</h2>
            <p className="text-muted-foreground text-xs">
              {isTr
                ? "Konuşma koçu, dersler, kelime örnekleri ve canlı sohbet bu hedefe göre uyarlanır."
                : "Coach, lessons, card examples, and live chat adapt to this goal."}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {LEARNING_GOALS.map((g) => {
              const active = learningGoal === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => void handleSelectGoal(g.id)}
                  className={
                    active
                      ? "bg-primary/10 ring-primary flex items-center gap-2 rounded-xl p-2.5 text-left ring-2 transition-all"
                      : "bg-card ring-foreground/10 hover:bg-accent/60 flex items-center gap-2 rounded-xl p-2.5 text-left ring-1 transition-all"
                  }
                >
                  <span aria-hidden className="text-lg leading-none">
                    {g.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold leading-tight">
                      {isTr ? g.labelTr : g.labelEn}
                    </span>
                    <span className="text-muted-foreground block truncate text-[11px]">
                      {isTr ? g.descTr : g.descEn}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                {isTr ? "Tekrar Yoğunluğu (FSRS)" : "Retention Target (FSRS)"}
              </span>
              <div className="bg-muted inline-flex items-center gap-0.5 rounded-full p-0.5">
                {(
                  [
                    [0.85, isTr ? "Hafif %85" : "Light 85%"],
                    [0.9, isTr ? "Dengeli %90" : "Balanced 90%"],
                    [0.93, isTr ? "Yoğun %93" : "Intense 93%"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => void handleSelectRetention(val)}
                    className={
                      requestRetention === val
                        ? "bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors"
                        : "text-muted-foreground hover:text-foreground rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-muted-foreground mt-1 text-[11px]">
              {requestRetention === 0.93
                ? isTr
                  ? "%93 daha sık tekrar yaptırır; günlük kart yükü belirgin artar."
                  : "93% schedules reviews more often and increases daily workload."
                : isTr
                  ? "Önerilen: Dengeli %90. Yeni ve sonraki tekrar aralıklarına uygulanır."
                  : "Recommended: Balanced 90%. Applies to upcoming card schedules."}
            </p>
          </div>

          <div className="border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                {isTr ? "İngilizce Telaffuz Aksanı" : "English Accent"}
              </span>
              <div className="bg-muted inline-flex items-center gap-0.5 rounded-full p-0.5">
                {(
                  [
                    ["en-US", "US (ABD)"],
                    ["en-GB", "UK (İng.)"],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleSelectAccent(code)}
                    className={
                      englishAccent === code
                        ? "bg-primary text-primary-foreground rounded-full px-3 py-1 text-[11px] font-bold transition-colors"
                        : "text-muted-foreground hover:text-foreground rounded-full px-3 py-1 text-[11px] font-medium transition-colors"
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-muted-foreground mt-1 text-[11px]">
              {isTr
                ? "Kartlar, Okuma + Dinleme ve Çevrimdışı Pratik seslendirmelerinde kullanılır."
                : "Applied to Cards, Listen & Read, and Offline Practice pronunciation."}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <div>
            <h2 className="font-semibold">🎨 {isTr ? "Tema" : "Theme"}</h2>
            <p className="text-muted-foreground text-xs">
              {isTr
                ? "Açık tema ferah lavanta-mor paleti kullanır; koyu tema göz yormayan gece çiviti tonundadır."
                : "Light uses a bright lavender-violet palette; Dark uses deep indigo night tones."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["light", isTr ? "☀️ Açık" : "☀️ Light"],
                ["dark", isTr ? "🌙 Koyu" : "🌙 Dark"],
                ["system", isTr ? "📱 Sistem" : "📱 System"],
              ] as [ThemeMode, string][]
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
          <div className="border-t pt-3">
            <p className="text-muted-foreground mb-2 text-xs">
              {isTr
                ? "Anki / tablo uyumlu kelime listesi (UTF-8 TSV: kelime [TAB] anlam)."
                : "Anki / spreadsheet compatible vocabulary list (UTF-8 TSV: front [TAB] back)."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void handleExportTsv()}>
                {isTr ? "TSV dışa aktar" : "Export TSV"}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => tsvFileRef.current?.click()}>
                {isTr ? "TSV içe aktar" : "Import TSV"}
              </Button>
              <input
                ref={tsvFileRef}
                type="file"
                accept=".tsv,.txt,text/tab-separated-values,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportTsv(file);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div ref={aboutRef} id="about">
        <Card>
          <CardContent className="flex flex-col gap-3">
            <div>
              <h2 className="font-semibold">
                💜 {isTr ? "Hakkında · Topluluk Sürümü" : "About · Community Edition"}
              </h2>
              <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
                {isTr
                  ? "Learngu CE, açık kaynaklı Learngu projesinin bağımsız Android topluluk sürümüdür (GNU AGPL-3.0). Android'e özel hata bildirimleri ve öneriler için aşağıdaki Sorun Bildir bağlantısını kullanabilirsin."
                  : "Learngu CE is an independent Android community edition of the open-source Learngu project (GNU AGPL-3.0). Please report Android-specific issues using the button below."}
              </p>
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-xl bg-muted/50 p-3.5 text-xs sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">{isTr ? "Orijinal Proje & Geliştirici" : "Original Project & Author"}</dt>
                <dd className="font-semibold">Berke Türk · Learngu</dd>
                <dd>
                  <a
                    href="https://github.com/berke-turk/learngu"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    <ExternalLink className="size-3 shrink-0" />
                    <span>github.com/berke-turk/learngu</span>
                  </a>
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">
                  {isTr ? "Android Topluluk Sürümü" : "Android Community Edition"}
                </dt>
                <dd className="font-semibold">Koray Aclan</dd>
                <dd>
                  <a
                    href="https://github.com/korayaclan/learngu"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    <ExternalLink className="size-3 shrink-0" />
                    <span>github.com/korayaclan/learngu</span>
                  </a>
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">{isTr ? "Lisans" : "License"}</dt>
                <dd className="font-semibold">GNU AGPL-3.0-or-later</dd>
                <dd>
                  <a
                    href="https://github.com/berke-turk/learngu/blob/main/LICENSE"
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    <ExternalLink className="size-3 shrink-0" />
                    <span>GNU AGPL-3.0</span>
                  </a>
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-muted-foreground">{isTr ? "Sürüm" : "Version"}</dt>
                <dd className="font-semibold">
                  v{installed?.versionName ?? FALLBACK_VERSION_NAME} (build {installed?.versionCode ?? FALLBACK_VERSION_CODE})
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2">
              <a
                href="https://github.com/korayaclan/learngu/issues"
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ExternalLink className="size-3.5" />
                {isTr ? "Android Sorunu Bildir" : "Report Android Issue"}
              </a>
            </div>

            <p className="text-muted-foreground text-[11px] leading-relaxed">
              {isTr
                ? "Açık kaynak bileşenler: React, Vite, Tailwind CSS, Capacitor, FSRS (ts-fsrs), shadcn/ui, Lucide Icons, Plus Jakarta Sans."
                : "Built with open-source tools: React, Vite, Tailwind CSS, Capacitor, FSRS (ts-fsrs), shadcn/ui, Lucide Icons, Plus Jakarta Sans."}
            </p>
          </CardContent>
        </Card>
      </div>

      <p className="text-muted-foreground text-center text-xs">
        <Link href="/profiles" className="underline">
          {isTr ? "Profilleri yönet" : "Manage profiles"}
        </Link>{" "}
        · Learngu CE ({isTr ? "Topluluk Sürümü" : "Community Edition"}) v{installed?.versionName ?? FALLBACK_VERSION_NAME} (GNU AGPL-3.0)
      </p>
    </main>
  );
}
