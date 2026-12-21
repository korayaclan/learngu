"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, AudioLines, ChevronRight, Languages, Loader2, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useFillLang, useIntlLocale, useLocale, useNativeLanguage, useT } from "@/components/i18n-provider";
import { TargetKeys, useTargetInput } from "@/components/target-keys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SwipeDeleteRow } from "@/components/ui/swipe-delete-row";
import { Textarea } from "@/components/ui/textarea";
import { ThemedSelect } from "@/components/ui/themed-select";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { useStudyTimer } from "@/hooks/use-study-timer";
import { api } from "@/lib/api-client";
import type { ChatMessage, ConversationDTO, Hint, TurnFeedback } from "@/lib/coach-types";
import { mistakeLabel } from "@/lib/mistake-types";
import { SCENARIO_CATEGORIES, scenarioText, type Scenario, type ScenarioCategory } from "@/lib/scenarios";
import { cn } from "@/lib/utils";

const ACTIVE_CONV_KEY = "learngu.speak.activeConversationId";

function readActiveConvId(): number | null {
  try {
    const raw = sessionStorage.getItem(ACTIVE_CONV_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeActiveConvId(id: number | null) {
  try {
    if (id === null) sessionStorage.removeItem(ACTIVE_CONV_KEY);
    else sessionStorage.setItem(ACTIVE_CONV_KEY, String(id));
  } catch {
    // ignore storage errors
  }
}

export function SpeakClient({ scenarios }: { scenarios: Scenario[] }) {
  const m = useT();
  const t = m.speak;
  const locale = useLocale();
  const intl = useIntlLocale();
  const text = (s: Scenario) => scenarioText(s, locale);
  const [conversation, setConversation] = useState<ConversationDTO | null>(null);
  const [recent, setRecent] = useState<ConversationDTO[]>([]);
  const [restoring, setRestoring] = useState(() => readActiveConvId() !== null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<ScenarioCategory | "all">("all");

  // Sekme değiştirip dönünce kullanıcı geri çıkmadıysa kaldığı sohbeti otomatik geri yükle
  useEffect(() => {
    const savedId = readActiveConvId();
    if (!savedId) return;
    let cancelled = false;
    api<ConversationDTO>(`/api/speak/conversations/${savedId}`)
      .then((c) => {
        if (!cancelled) setConversation(c);
      })
      .catch(() => {
        writeActiveConvId(null);
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (conversation) return;
    api<ConversationDTO[]>("/api/speak/conversations")
      .then(setRecent)
      .catch((e: Error) => setError(e.message));
  }, [conversation]);

  function openConversation(c: ConversationDTO) {
    writeActiveConvId(c.id);
    setConversation(c);
  }

  function closeConversation() {
    writeActiveConvId(null);
    setConversation(null);
  }

  async function start(scenarioId: string, forceNew = false) {
    setError(null);
    if (!forceNew) {
      const existing = recent.find((c) => c.scenario === scenarioId);
      if (existing) {
        openConversation(existing);
        return;
      }
    }
    try {
      const created = await api<ConversationDTO>("/api/speak/conversations", {
        method: "POST",
        body: JSON.stringify({ scenario: scenarioId }),
      });
      openConversation(created);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function deleteRecent(id: number) {
    setError(null);
    const prev = recent;
    setRecent((list) => list.filter((c) => c.id !== id));
    if (readActiveConvId() === id) writeActiveConvId(null);
    try {
      await api(`/api/speak/conversations/${id}`, { method: "DELETE" });
    } catch (e) {
      setRecent(prev);
      setError((e as Error).message);
    }
  }

  async function resetActiveConversation(current: ConversationDTO) {
    if (!window.confirm(t.confirmReset)) return;
    setError(null);
    try {
      await api(`/api/speak/conversations/${current.id}`, { method: "DELETE" });
      setRecent((list) => list.filter((c) => c.id !== current.id));
      await start(current.scenario, true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (restoring) {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
        <p className="text-muted-foreground">{m.common.loading}</p>
      </main>
    );
  }

  if (conversation) {
    const scenario = scenarios.find((s) => s.id === conversation.scenario);
    return (
      <ChatView
        key={conversation.id}
        conversation={conversation}
        title={scenario ? text(scenario).title : conversation.scenario}
        voice={scenario?.voice}
        onChange={setConversation}
        onBack={closeConversation}
        onReset={() => resetActiveConversation(conversation)}
      />
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <div>
        <h1 className="text-3xl font-extrabold">{t.title}</h1>
        <p className="text-muted-foreground text-sm">{t.intro(scenarios.length)}</p>
      </div>
      <Link
        href="/live"
        className="bg-card ring-primary/20 hover:bg-accent/60 flex items-center justify-between gap-3 rounded-2xl p-3.5 ring-1 transition-colors"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-primary/12 text-primary flex size-9 shrink-0 items-center justify-center rounded-xl">
            <AudioLines className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">
              {locale === "tr" ? "Canlı Sesli Sohbet (Live)" : "Live Voice Chat"}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {locale === "tr"
                ? "Yazmadan, karşılıklı sesli konuşma"
                : "Hands-free back-and-forth voice conversation"}
            </p>
          </div>
        </div>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </Link>
      {error && <ErrorBox message={error} />}

      {recent.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold">{t.recent}</h2>
              <span className="text-muted-foreground text-xs">{recent.length}</span>
            </div>
            <span className="text-muted-foreground text-[11px]">{m.lesson.swipeToDeleteHint}</span>
          </div>
          <div className="flex flex-col gap-2">
            {recent.map((c) => {
              const turns = c.messages.filter((msg) => msg.role === "user").length;
              const sc = scenarios.find((s) => s.id === c.scenario);
              return (
                <SwipeDeleteRow
                  key={c.id}
                  onSelect={() => openConversation(c)}
                  onDelete={() => deleteRecent(c.id)}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="bg-accent flex size-9 shrink-0 items-center justify-center rounded-xl text-lg" aria-hidden>
                      {sc?.icon ?? "💬"}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {sc ? text(sc).title : c.scenario}
                      </span>
                      <span className="text-muted-foreground block text-xs">
                        {t.messages(turns)} · {new Date(c.createdAt).toLocaleDateString(intl)}
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
                </SwipeDeleteRow>
              );
            })}
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t.groups}>
        {[{ id: "all" as const, titleTr: t.all, titleEn: t.all }, ...SCENARIO_CATEGORIES].map((c) => {
          const count = c.id === "all" ? scenarios.length : scenarios.filter((s) => s.category === c.id).length;
          const on = category === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setCategory(c.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition-colors",
                on
                  ? "bg-primary text-primary-foreground ring-primary"
                  : "bg-card text-muted-foreground ring-foreground/10 hover:text-foreground",
              )}
            >
              {locale === "tr" ? c.titleTr : c.titleEn} <span className="opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {SCENARIO_CATEGORIES.filter((c) => category === "all" || category === c.id).map((c) => {
        const list = scenarios
          .filter((s) => s.category === c.id)
          .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
        if (!list.length) return null;
        return (
          <section key={c.id} className="flex flex-col gap-3">
            {category === "all" && <h2 className="text-lg font-bold">{locale === "tr" ? c.titleTr : c.titleEn}</h2>}
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((s) => {
                const ongoing = recent.find((r) => r.scenario === s.id);
                return (
                  <button key={s.id} type="button" onClick={() => start(s.id)} className="group rounded-2xl text-left">
                    <Card
                      className={cn(
                        "group-hover:ring-primary/50 h-full transition-all group-hover:-translate-y-0.5",
                        ongoing && "ring-primary/30",
                      )}
                    >
                      <CardHeader className="grid-cols-[auto_1fr] gap-x-3">
                        <span
                          className="bg-accent row-span-2 flex size-11 items-center justify-center rounded-xl text-2xl"
                          aria-hidden
                        >
                          {s.icon}
                        </span>
                        <CardTitle className="flex items-center justify-between gap-2">
                          <span className="truncate">{text(s).title}</span>
                          <span
                            className="text-muted-foreground ring-foreground/10 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1"
                            title={t.minLevel}
                          >
                            {s.level}+
                          </span>
                        </CardTitle>
                        <CardDescription>{text(s).description}</CardDescription>
                      </CardHeader>
                    </Card>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </main>
  );
}

const LEVEL_ORDER = { A1: 0, A2: 1, B1: 2 } as const;

function ChatView({
  conversation,
  title,
  voice,
  onChange,
  onBack,
  onReset,
}: {
  conversation: ConversationDTO;
  title: string;
  voice?: string;
  onChange: (c: ConversationDTO) => void;
  onBack: () => void;
  onReset: () => void;
}) {
  const L = useFillLang();
  const t = useT().speak;
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const keys = useTargetInput();
  const waitingForUser = conversation.messages.at(-1)?.role === "assistant";

  const tts = useSpeechSynthesis(voice);
  useStudyTimer("speaking");
  const micBaseRef = useRef("");
  const stt = useSpeechRecognition((final, interim) => {
    const spoken = (final + interim).trim();
    const base = micBaseRef.current;
    setText(base && spoken ? `${base} ${spoken}` : base || spoken);
  });

  function toggleMic() {
    if (stt.listening) {
      stt.stop();
      return;
    }
    tts.stop(); // koç konuşurken mikrofon onu duymasın
    micBaseRef.current = text.trim();
    stt.start();
  }

  // Koçun yeni cevabını otomatik oku. Eski bir sohbet açılınca geçmişi okuma;
  // yeni sohbette açılış cümlesini oku.
  const messageCount = conversation.messages.length;
  const lastSpokenRef = useRef(messageCount > 1 ? messageCount - 1 : -1);
  const { autoRead, speak } = tts;
  useEffect(() => {
    const idx = conversation.messages.length - 1;
    const last = conversation.messages[idx];
    if (last?.role === "assistant" && idx > lastSpokenRef.current) {
      lastSpokenRef.current = idx;
      if (autoRead) speak(last.content);
    }
  }, [conversation.messages, autoRead, speak]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation.messages.length, pending, hint]);

  async function askHint() {
    setError(null);
    setHintLoading(true);
    try {
      setHint(
        await api<Hint>(`/api/speak/conversations/${conversation.id}/hint`, {
          method: "POST",
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setHintLoading(false);
    }
  }

  function applySuggestion(en: string) {
    setText(en);
    inputRef.current?.focus();
  }

  async function send() {
    const message = text.trim();
    if (!message || pending) return;
    if (stt.listening) stt.stop();
    setError(null);
    setPending(message);
    setText("");
    setHint(null);
    try {
      onChange(
        await api<ConversationDTO>(`/api/speak/conversations/${conversation.id}/messages`, {
          method: "POST",
          body: JSON.stringify({ text: message }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
      setText(message); // mesaj kaybolmasın, düzeltip tekrar gönderilebilsin
    } finally {
      setPending(null);
    }
  }

  async function flag(mistakeId: number, flaggedWrong: boolean) {
    try {
      await api(`/api/mistakes/${mistakeId}`, {
        method: "PATCH",
        body: JSON.stringify({ flaggedWrong }),
      });
      onChange({
        ...conversation,
        messages: conversation.messages.map((m) =>
          m.role === "user" && m.feedback
            ? {
                ...m,
                feedback: {
                  ...m.feedback,
                  corrections: m.feedback.corrections.map((c) =>
                    c.mistakeId === mistakeId ? { ...c, flaggedWrong } : c,
                  ),
                },
              }
            : m,
        ),
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function rate(index: number, rating: "good" | "bad" | null) {
    try {
      const updated = await api<ConversationDTO>(`/api/speak/conversations/${conversation.id}/rating`, {
        method: "POST",
        body: JSON.stringify({ index, rating }),
      });
      onChange(updated);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main
      className="mx-auto flex h-[calc(100dvh-var(--nav-bottom))] w-full max-w-3xl flex-col"
      data-speak-voice={voice}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          aria-label={t.back}
          title={t.back}
          className="size-9 shrink-0 rounded-full p-0"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-base font-bold">{title}</h1>
        <div className="flex shrink-0 items-center gap-1 text-sm">
          {tts.supported && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => tts.setAutoRead(!tts.autoRead)}
                aria-label={tts.autoRead ? t.autoReadOn : t.autoReadOff}
                title={tts.autoRead ? t.autoReadOn : t.autoReadOff}
                aria-pressed={tts.autoRead}
                className={cn(
                  "size-9 rounded-full p-0",
                  tts.autoRead
                    ? "bg-primary/12 text-primary ring-primary/25 hover:bg-primary/20 ring-1"
                    : "text-muted-foreground",
                )}
              >
                {tts.autoRead ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
              </Button>
              <ThemedSelect
                title={t.speed}
                ariaLabel={t.speed}
                size="xs"
                value={String(tts.rate)}
                onChange={(v) => tts.setRate(Number(v))}
                options={[
                  { value: "0.75", label: t.speeds.slow },
                  { value: "0.95", label: t.speeds.normal },
                  { value: "1.1", label: t.speeds.fast },
                ]}
              />
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              tts.stop();
              if (stt.listening) stt.stop();
              onReset();
            }}
            disabled={pending !== null}
            aria-label={t.reset}
            title={t.reset}
            className="text-muted-foreground hover:text-destructive size-9 rounded-full p-0"
          >
            <RotateCcw className="size-4" aria-hidden />
          </Button>
        </div>
      </header>
      {tts.deviceVoiceMissing && (
        <p className="bg-muted text-muted-foreground border-b px-3 py-2 text-xs">{t.noDeviceVoice}</p>
      )}

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4">
        {conversation.messages.map((m, i) => (
          <MessageBubble key={i} message={m} onFlag={flag} onRate={(r) => rate(i, r)} tts={tts} />
        ))}
        {pending && (
          <>
            <Bubble role="user">{pending}</Bubble>
            <div className="bg-card ring-foreground/[0.07] text-muted-foreground inline-flex items-center gap-2 self-start rounded-2xl rounded-bl-md px-4 py-2.5 text-sm ring-1">
              <span className="inline-flex items-center gap-1" aria-hidden>
                <span className="bg-primary/65 size-1.5 animate-bounce rounded-full [animation-delay:-0.3s]" />
                <span className="bg-primary/65 size-1.5 animate-bounce rounded-full [animation-delay:-0.15s]" />
                <span className="bg-primary/65 size-1.5 animate-bounce rounded-full" />
              </span>
              <span>{t.typing}</span>
            </div>
          </>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="flex flex-col gap-2 border-t p-3">
        {error && <ErrorBox message={error} />}
        {stt.error && <ErrorBox message={stt.error} />}
        {hint && <HintPanel hint={hint} onUse={applySuggestion} onClose={() => setHint(null)} tts={tts} />}
        {!hint && waitingForUser && !pending && (
          <Button variant="outline" size="sm" className="self-start" onClick={askHint} disabled={hintLoading}>
            {hintLoading ? t.hintLoading : t.hint}
          </Button>
        )}
        <TargetKeys inputRef={inputRef} input={keys} compact className="items-start" />
        <div className="flex items-end gap-2">
          <Textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(keys.transform(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={stt.listening ? L(t.listening) : L(stt.supported ? t.placeholder : t.placeholderNoMic)}
            rows={1}
            className="min-h-11 max-h-28 resize-none"
            autoFocus
          />
          {stt.supported && (
            <Button
              type="button"
              variant={stt.listening ? "destructive" : "outline"}
              onClick={toggleMic}
              disabled={pending !== null}
              aria-label={stt.listening ? t.stopListening : t.dictate}
              className={cn(stt.listening && "animate-pulse")}
            >
              {stt.listening ? "⏹" : "🎤"}
            </Button>
          )}
          <Button onClick={send} disabled={!text.trim() || pending !== null}>
            {t.send}
          </Button>
        </div>
      </div>
    </main>
  );
}

type TTS = ReturnType<typeof useSpeechSynthesis>;

function SpeakButton({ text, tts, className }: { text: string; tts: TTS; className?: string }) {
  const c = useT().cards;
  if (!tts.supported) return null;
  const active = tts.speakingText === text;
  const loading = tts.loadingText === text;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (active) tts.stop();
        else tts.speak(text);
      }}
      className={cn("text-muted-foreground hover:text-foreground shrink-0 text-sm", className)}
      aria-label={active ? c.stopReading : c.readAloud}
    >
      {loading ? <span className="inline-block animate-pulse">⏳</span> : active ? "⏹" : "🔊"}
    </button>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  return (
    <div
      data-speak
      className={cn(
        "max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed whitespace-pre-wrap",
        role === "user"
          ? "bg-primary text-primary-foreground self-end rounded-br-md"
          : "bg-card ring-foreground/[0.07] self-start rounded-bl-md ring-1",
      )}
    >
      {children}
    </div>
  );
}

function MessageBubble({
  message,
  onFlag,
  onRate,
  tts,
}: {
  message: ChatMessage;
  onFlag: (mistakeId: number, flaggedWrong: boolean) => void;
  onRate: (rating: "good" | "bad" | null) => void;
  tts: TTS;
}) {
  if (message.role === "assistant") {
    return <AssistantMessageBubble message={message} onRate={onRate} tts={tts} />;
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Bubble role="user">{message.content}</Bubble>
      {message.feedback && <FeedbackBox feedback={message.feedback} onFlag={onFlag} tts={tts} />}
    </div>
  );
}

function AssistantMessageBubble({
  message,
  onRate,
  tts,
}: {
  message: Extract<ChatMessage, { role: "assistant" }>;
  onRate: (rating: "good" | "bad" | null) => void;
  tts: TTS;
}) {
  const m = useT();
  const t = m.speak;
  const [translation, setTranslation] = useState<string | null>(null);
  const [showTr, setShowTr] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [trError, setTrError] = useState<string | null>(null);

  async function toggleTranslate() {
    if (showTr) {
      setShowTr(false);
      return;
    }
    if (translation) {
      setShowTr(true);
      return;
    }
    setShowTr(true);
    setTranslating(true);
    setTrError(null);
    try {
      const res = await api<{ translationTr: string }>("/api/translate", {
        method: "POST",
        body: JSON.stringify({ text: message.content, context: message.content }),
      });
      setTranslation(res.translationTr);
    } catch (e) {
      setTrError((e as Error).message);
    } finally {
      setTranslating(false);
    }
  }

  return (
    <div className="flex max-w-[88%] flex-col items-start gap-1.5 self-start">
      <div className="bg-card ring-foreground/[0.07] rounded-2xl rounded-bl-md px-4 py-2.5 leading-relaxed whitespace-pre-wrap ring-1">
        <p data-speak>{message.content}</p>
        {showTr && (
          <div className="border-border/70 mt-2 border-t pt-2 text-sm">
            {translating ? (
              <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                <Loader2 className="size-3 animate-spin" aria-hidden />
                {m.selection.translating}
              </span>
            ) : trError ? (
              <p className="text-destructive text-xs">{trError}</p>
            ) : (
              <p className="text-muted-foreground">{translation}</p>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 pl-1">
        <SpeakButton text={message.content} tts={tts} />
        <button
          type="button"
          onClick={() => void toggleTranslate()}
          disabled={translating}
          aria-pressed={showTr}
          aria-label={showTr ? t.hideTranslation : t.translate}
          title={showTr ? t.hideTranslation : t.translate}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors",
            showTr
              ? "bg-primary/12 text-primary ring-primary/25 ring-1"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {translating ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Languages className="size-3.5" aria-hidden />
          )}
          <span>{showTr ? t.hideTranslation : t.translate}</span>
        </button>
        {message.callId && <RateButtons rating={message.rating} onRate={onRate} />}
      </div>
    </div>
  );
}

function FeedbackBox({
  feedback,
  onFlag,
  tts,
}: {
  feedback: TurnFeedback;
  onFlag: (mistakeId: number, flaggedWrong: boolean) => void;
  tts: TTS;
}) {
  const L = useFillLang();
  const t = useT().speak;
  const locale = useLocale();
  const native = useNativeLanguage();
  const usedNative = Boolean(feedback.usedNativeLanguage ?? feedback.usedTurkish);
  const count = feedback.corrections.filter((c) => !c.flaggedWrong).length;
  const [open, setOpen] = useState(count > 0 || usedNative);
  const addedWords = feedback.newWords.filter((w) => w.added).length;

  return (
    <div className="w-full max-w-[85%] text-sm">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="text-muted-foreground hover:text-foreground ml-auto flex items-center gap-2"
      >
        {usedNative ? (
          <Badge variant="outline">{native.toUpperCase()} → EN</Badge>
        ) : count > 0 ? (
          <Badge variant="destructive">{t.corrections(count)}</Badge>
        ) : (
          <Badge variant="secondary">{t.noMistakes}</Badge>
        )}
        {addedWords > 0 && <Badge variant="outline">{t.addedCards(addedWords)}</Badge>}
        <span>{open ? t.hide : t.show}</span>
      </button>

      {open && (
        <div className="bg-card mt-2 flex flex-col gap-3 rounded-lg border p-3">
          {feedback.corrections.map((c) => (
            <div key={c.mistakeId} className={cn("flex flex-col gap-1", c.flaggedWrong && "opacity-50")}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{mistakeLabel(c.type, locale)}</Badge>
                <button
                  type="button"
                  onClick={() => onFlag(c.mistakeId, !c.flaggedWrong)}
                  className="text-muted-foreground hover:text-foreground text-xs underline"
                >
                  {c.flaggedWrong ? t.unflag : t.flagCorrection}
                </button>
              </div>
              <p>
                <span data-speak className="text-destructive line-through">
                  {c.original}
                </span>
                {" → "}
                <span data-speak className="font-medium text-green-700 dark:text-green-400">
                  {c.corrected}
                </span>
              </p>
              <p className="text-muted-foreground">{c.explanationTr}</p>
            </div>
          ))}

          {feedback.betterVersion && (
            <div>
              <p className="text-muted-foreground text-xs">{usedNative ? L(t.sayItLikeThis) : t.moreNatural}</p>
              <p className="flex items-start gap-2 italic">
                <span data-speak>{feedback.betterVersion}</span>
                <SpeakButton text={feedback.betterVersion} tts={tts} />
              </p>
            </div>
          )}

          {feedback.newWords.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-muted-foreground text-xs">{t.newWords}</p>
              {feedback.newWords.map((w) => (
                <p key={w.word}>
                  <span data-speak className="font-medium">
                    {w.word}
                  </span>{" "}
                  — {w.meaningTr}
                  {!w.added && <span className="text-muted-foreground text-xs">{t.alreadyInCards}</span>}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HintPanel({
  hint,
  onUse,
  onClose,
  tts,
}: {
  hint: Hint;
  onUse: (en: string) => void;
  onClose: () => void;
  tts: TTS;
}) {
  const t = useT().speak;
  return (
    <div className="bg-card flex max-h-[45dvh] flex-col gap-3 overflow-y-auto rounded-lg border p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-muted-foreground text-xs">{t.whatAsks}</p>
          <p className="font-medium">{hint.questionTr}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label={t.closeHint}>
          ✕
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground text-xs">{t.examples}</p>
        {hint.suggestions.map((sug, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onUse(sug.en)}
            className="hover:border-primary flex flex-col gap-0.5 rounded-md border p-2 text-left transition-colors"
          >
            <span className="flex items-center gap-2">
              <Badge variant="secondary">{t.levels[sug.level]}</Badge>
              <span data-speak className="flex-1">
                {sug.en}
              </span>
              <SpeakButton text={sug.en} tts={tts} />
            </span>
            <span className="text-muted-foreground text-xs">{sug.tr}</span>
          </button>
        ))}
      </div>

      {hint.usefulPhrases.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-muted-foreground text-xs">{t.phrases}</p>
          {hint.usefulPhrases.map((p, i) => (
            <p key={i}>
              <span data-speak className="font-medium">
                {p.en}
              </span>{" "}
              — {p.tr}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
      {message}
    </div>
  );
}

/** Koç cevabına 👍/👎: modelin ileride eğitilmesi için etiket (PLAN.md "Kendini eğiten yapı"). */
function RateButtons({ rating, onRate }: { rating?: "good" | "bad"; onRate: (rating: "good" | "bad" | null) => void }) {
  const t = useT().speak;
  const options = [
    { value: "good", icon: "👍", label: t.goodReply },
    { value: "bad", icon: "👎", label: t.badReply },
  ] as const;
  return (
    <div className="mb-2 flex">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onRate(rating === o.value ? null : o.value)}
          aria-label={o.label}
          aria-pressed={rating === o.value}
          title={rating === o.value ? t.removeRating : o.label}
          className={cn(
            "rounded-md px-1 py-0.5 text-xs transition",
            rating === o.value ? "bg-muted opacity-100" : "opacity-30 grayscale hover:opacity-80 hover:grayscale-0",
          )}
        >
          {o.icon}
        </button>
      ))}
    </div>
  );
}
