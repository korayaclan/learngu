"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/components/i18n-provider";
import { Logo } from "@/components/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemedSelect } from "@/components/ui/themed-select";
import { api } from "@/lib/api-client";
import type { Messages } from "@/lib/i18n";
import { LANGUAGES } from "@/lib/languages";
import { cn } from "@/lib/utils";

type Choice = { id: string; label: string; description: string; sizeGB: number };
type SetupState = {
  needsSetup: boolean;
  provider: "local" | "anthropic" | "openai";
  api: { preset: "openai" | "gemini" | "custom"; baseUrl: string; model: string; hasKey: boolean };
  modelFile: string | null;
  hardware: { gpu: string | null; vramGB: number; ramGB: number; recommended: string };
  choices: Choice[];
  download: {
    status: "idle" | "downloading" | "voice" | "done" | "error" | "canceled";
    modelId?: string;
    downloadedBytes: number;
    totalBytes: number;
    etaSeconds?: number;
    error?: string;
  };
  nativeLanguage: string | null;
  guessedLanguage: string;
};

const GPU_NAME: Record<string, string> = { cuda: "NVIDIA (CUDA)", vulkan: "Vulkan", metal: "Apple (Metal)" };
const gb = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);

function eta(t: Messages["setup"], seconds?: number) {
  if (!seconds || seconds <= 0) return "";
  if (seconds < 60) return t.secondsLeft(seconds);
  return t.minutesLeft(Math.ceil(seconds / 60));
}

export function SetupClient() {
  const t = useT().setup;
  const common = useT().common;
  const router = useRouter();
  const [state, setState] = useState<SetupState | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    api<SetupState>("/api/setup")
      .then(setState)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(refresh, [refresh]);

  const status = state?.download.status;
  const active = status === "downloading" || status === "voice";
  useEffect(() => {
    if (!active) return;
    const t = setInterval(refresh, 1000);
    return () => clearInterval(t);
  }, [active, refresh]);

  async function send(body: Record<string, string>) {
    setBusy(true);
    setError(null);
    try {
      setState(await api<SetupState>("/api/setup", { method: "POST", body: JSON.stringify(body) }));
      // Ana dil değişince arayüz dili de değişir: sunucu bileşenlerini yeniden çiz
      if (body.action === "language") router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // İlk açılış: ana dil henüz kayıtlı değilse tahmini kaydet (kullanıcı hemen üstte değiştirebilir)
  const savedGuess = useRef(false);
  useEffect(() => {
    if (state && !state.nativeLanguage && !savedGuess.current) {
      savedGuess.current = true;
      void send({ action: "language", code: state.guessedLanguage });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const choice = picked ?? state?.hardware.recommended ?? null;
  const d = state?.download;
  const pct = d && d.totalBytes ? Math.min(100, Math.round((d.downloadedBytes / d.totalBytes) * 100)) : 0;
  const ready = state && !state.needsSetup;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 p-4 pb-10 sm:p-6">
      <section className="brand-glow -mx-4 -mt-4 flex flex-col gap-3 px-4 pt-8 pb-2 sm:-mx-6 sm:-mt-6 sm:rounded-b-3xl sm:px-6">
        <Logo markClassName="size-8" />
        <h1 className="text-3xl font-extrabold">{ready ? t.titleSettings : t.titleWelcome}</h1>
        <p className="text-muted-foreground">{t.intro}</p>
      </section>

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
              onChange={(code) => send({ action: "language", code })}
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

      {error && (
        <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
          {error}
        </div>
      )}
      {!state && !error && <p className="text-muted-foreground">{t.checking}</p>}

      {state && (
        <>
          {ready && !active && status !== "done" && (
            <Card className="ring-primary/40 ring-2">
              <CardContent className="flex flex-col items-start gap-3">
                <p className="font-semibold">
                  {t.ready}{" "}
                  {state.provider === "anthropic"
                    ? t.readyClaude
                    : state.provider === "openai"
                      ? t.readyApi(state.api.model)
                      : t.readyLocal(state.modelFile ?? "")}
                </p>
                <Link href="/" className={buttonVariants({ size: "lg" })}>
                  {t.start}
                </Link>
              </CardContent>
            </Card>
          )}

          <p className="text-muted-foreground text-sm">
            {state.hardware.gpu
              ? t.gpu(GPU_NAME[state.hardware.gpu] ?? state.hardware.gpu, state.hardware.vramGB, state.hardware.ramGB)
              : t.noGpu(state.hardware.ramGB)}
          </p>

          {active || status === "error" || (status === "done" && d?.modelId) ? (
            <Card>
              <CardContent className="flex flex-col gap-3">
                <p className="font-semibold">
                  {status === "downloading" &&
                    t.downloading(state.choices.find((c) => c.id === d?.modelId)?.label ?? "")}
                  {status === "voice" && t.preparingVoice}
                  {status === "done" && t.done}
                  {status === "error" && t.failed}
                </p>
                <div
                  className="bg-muted h-3 overflow-hidden rounded-full"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className="bg-primary h-full rounded-full transition-[width]" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-muted-foreground text-sm">
                  {common.percent(pct)} · {gb(d!.downloadedBytes)} / {gb(d!.totalBytes)} GB{" "}
                  {eta(t, d?.etaSeconds) && `· ${eta(t, d?.etaSeconds)}`}
                </p>
                {status === "error" && <p className="text-destructive text-sm">{d?.error}</p>}
                <div className="flex gap-2">
                  {status === "downloading" && (
                    <Button variant="outline" onClick={() => send({ action: "cancel" })} disabled={busy}>
                      {t.pause}
                    </Button>
                  )}
                  {status === "error" && d?.modelId && (
                    <Button onClick={() => send({ action: "download", modelId: d.modelId! })} disabled={busy}>
                      {t.resume}
                    </Button>
                  )}
                  {status === "done" && (
                    <Link href="/" className={buttonVariants({ size: "lg" })}>
                      {t.start}
                    </Link>
                  )}
                </div>
                {status === "downloading" && <p className="text-muted-foreground text-xs">{t.closeHint}</p>}
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-col gap-2" role="radiogroup" aria-label={t.modelGroup}>
                {state.choices.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={choice === c.id}
                    onClick={() => setPicked(c.id)}
                    className={cn(
                      "bg-card flex items-start gap-3 rounded-2xl p-4 text-left ring-1 transition-all",
                      choice === c.id ? "ring-primary ring-2" : "ring-foreground/10 hover:ring-foreground/25",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-1 size-4 shrink-0 rounded-full border-2",
                        choice === c.id
                          ? "border-primary bg-primary shadow-[inset_0_0_0_3px_var(--card)]"
                          : "border-muted-foreground/40",
                      )}
                    />
                    <span className="flex flex-col gap-0.5">
                      <span className="font-semibold">
                        {c.label} · {c.sizeGB} GB
                        {c.id === state.hardware.recommended && (
                          <span className="bg-accent text-accent-foreground ml-2 rounded-full px-2 py-0.5 text-[11px]">
                            {t.recommended}
                          </span>
                        )}
                      </span>
                      <span className="text-muted-foreground text-sm">{t.models[c.id] ?? c.description}</span>
                    </span>
                  </button>
                ))}
              </div>
              <Button
                size="lg"
                onClick={() => choice && send({ action: "download", modelId: choice })}
                disabled={busy || !choice}
              >
                {status === "canceled" ? t.continueDownload : t.download}
              </Button>
              <p className="text-muted-foreground text-xs">{t.source}</p>
            </>
          )}

          <Advanced state={state} busy={busy} send={send} />
        </>
      )}
    </main>
  );
}

function Advanced({
  state,
  busy,
  send,
}: {
  state: SetupState;
  busy: boolean;
  send: (body: Record<string, string>) => Promise<void>;
}) {
  const t = useT().setup;
  const [file, setFile] = useState("");
  const [key, setKey] = useState("");
  return (
    <details className="bg-card ring-foreground/10 rounded-2xl p-4 ring-1">
      <summary className="cursor-pointer font-semibold">{t.advanced}</summary>
      <div className="mt-4 flex flex-col gap-5">
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (file.trim()) void send({ action: "file", path: file });
          }}
        >
          <label className="text-sm font-medium" htmlFor="gguf">
            {t.ownModel}
          </label>
          <div className="flex gap-2">
            <Input
              id="gguf"
              value={file}
              onChange={(e) => setFile(e.target.value)}
              placeholder="C:\Modeller\Qwen3-8B-Q4_K_M.gguf"
              spellCheck={false}
            />
            <Button type="submit" variant="outline" disabled={busy || !file.trim()}>
              {t.use}
            </Button>
          </div>
        </form>

        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (key.trim()) void send({ action: "anthropic", key }).then(() => setKey(""));
          }}
        >
          <label className="text-sm font-medium" htmlFor="api-key">
            {t.claudeLabel}
          </label>
          <div className="flex gap-2">
            <Input
              id="api-key"
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="sk-ant-…"
              autoComplete="off"
              spellCheck={false}
            />
            <Button type="submit" variant="outline" disabled={busy || !key.trim()}>
              {t.save}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">{t.keyHelp}</p>
        </form>

        <ApiForm state={state} busy={busy} send={send} />

        {state.provider !== "local" && state.modelFile && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => send({ action: "local" })}
          >
            {t.backToLocal(state.modelFile)}
          </Button>
        )}
      </div>
    </details>
  );
}

const API_PRESETS = {
  openai: { label: "ChatGPT (OpenAI)", model: "gpt-5-mini", keyUrl: "platform.openai.com" },
  gemini: { label: "Gemini (Google)", model: "gemini-2.5-flash", keyUrl: "aistudio.google.com" },
  custom: { label: "OpenAI uyumlu / OpenAI-compatible", model: "", keyUrl: "" },
} as const;

/** ChatGPT, Gemini ya da OpenAI uyumlu başka bir API (OpenRouter, Ollama, LM Studio...). */
function ApiForm({
  state,
  busy,
  send,
}: {
  state: SetupState;
  busy: boolean;
  send: (body: Record<string, string>) => Promise<void>;
}) {
  const t = useT().setup;
  const saved = state.provider === "openai";
  const [preset, setPreset] = useState<keyof typeof API_PRESETS>(saved ? state.api.preset : "openai");
  const [model, setModel] = useState((saved && state.api.model) || API_PRESETS[preset].model);
  const [baseUrl, setBaseUrl] = useState(state.api.preset === "custom" ? state.api.baseUrl : "");
  const [key, setKey] = useState("");
  const active = state.provider === "openai" && state.api.preset === preset;
  const p = API_PRESETS[preset];

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send({ action: "openai", preset, model, baseUrl, key }).then(() => setKey(""));
      }}
    >
      <p className="text-sm font-medium">{t.apiLabel}</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(API_PRESETS) as (keyof typeof API_PRESETS)[]).map((id) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={preset === id ? "default" : "outline"}
            onClick={() => {
              setPreset(id);
              setModel(state.api.preset === id && state.api.model ? state.api.model : API_PRESETS[id].model);
            }}
          >
            {API_PRESETS[id].label}
          </Button>
        ))}
      </div>
      {preset === "custom" && (
        <Input
          value={baseUrl}
          onChange={(e) => setBaseUrl(e.target.value)}
          placeholder="https://openrouter.ai/api/v1 · http://localhost:11434/v1"
          aria-label={t.apiBaseUrl}
          spellCheck={false}
        />
      )}
      <Input
        value={model}
        onChange={(e) => setModel(e.target.value)}
        placeholder={t.apiModel}
        aria-label={t.apiModel}
        spellCheck={false}
      />
      <div className="flex gap-2">
        <Input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={active && state.api.hasKey ? t.apiKeySaved : t.apiKey}
          aria-label={t.apiKey}
          autoComplete="off"
          spellCheck={false}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={busy || !model.trim() || (preset === "custom" && !baseUrl.trim())}
        >
          {t.save}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{t.apiHelp(p.keyUrl)}</p>
    </form>
  );
}
