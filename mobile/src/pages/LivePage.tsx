import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Captions,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  KeyRound,
} from "lucide-react";
import { useLocale } from "@/components/i18n-provider";
import { buttonVariants } from "@/components/ui/button";
import { getActiveProfile } from "@/lib/profile";
import { cn } from "@/lib/utils";
import { activeProviderLabel, needsSetup } from "../engine/settings";
import { useSpeechRecognition } from "../hooks/use-speech-recognition";
import { useSpeechSynthesis } from "../hooks/use-speech-synthesis";

type LivePhase = "idle" | "listening" | "ready" | "thinking" | "speaking";
type TopicId = "free" | "cafe" | "travel" | "job";
type LiveTurn = { id: number; role: "user" | "assistant"; text: string; translation?: string };

const TOPICS: { id: TopicId; icon: string; tr: string; en: string }[] = [
  { id: "free", icon: "💬", tr: "Serbest Sohbet", en: "Free Chat" },
  { id: "cafe", icon: "☕", tr: "Kafe", en: "Cafe" },
  { id: "travel", icon: "✈️", tr: "Seyahat", en: "Travel" },
  { id: "job", icon: "💼", tr: "İş Görüşmesi", en: "Job Interview" },
];

const LEVELS = ["A1", "A2", "B1", "B2"] as const;

export function LivePage() {
  const router = useRouter();
  const locale = useLocale();
  const isTr = locale === "tr";

  const [apiMissing, setApiMissing] = useState<boolean>(() => needsSetup());
  const [providerLabel, setProviderLabel] = useState<string | null>(() => activeProviderLabel());
  const [topic, setTopic] = useState<TopicId>("free");
  const [level, setLevel] = useState<string>("A2");
  const [phase, setPhase] = useState<LivePhase>("idle");
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [interimText, setInterimText] = useState("");
  const [showCaptions, setShowCaptions] = useState(true);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRef = useRef(false);
  const runIdRef = useRef(0);
  const nextIdRef = useRef(1);
  const turnsRef = useRef<LiveTurn[]>([]);
  const topicRef = useRef<TopicId>(topic);
  const levelRef = useRef<string>(level);
  const pendingTranscriptRef = useRef("");
  const sentThisListenRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const autoRetryRef = useRef(0);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  turnsRef.current = turns;
  topicRef.current = topic;
  levelRef.current = level;

  const tts = useSpeechSynthesis();

  useEffect(() => {
    const sync = () => {
      setApiMissing(needsSetup());
      setProviderLabel(activeProviderLabel());
    };
    sync();
    window.addEventListener("learngu:settings-changed", sync);
    window.addEventListener("learngu:profile-changed", sync);
    return () => {
      window.removeEventListener("learngu:settings-changed", sync);
      window.removeEventListener("learngu:profile-changed", sync);
    };
  }, []);

  useEffect(() => {
    void getActiveProfile().then((p) => {
      if (p?.cefrLevel && (LEVELS as readonly string[]).includes(p.cefrLevel.toUpperCase())) {
        setLevel(p.cefrLevel.toUpperCase());
      }
    });
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns.length, interimText]);

  const startListeningRef = useRef<() => void>(() => {});
  const sendTurnRef = useRef<(text: string) => Promise<void>>(async () => {});

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const scheduleSilenceSend = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = window.setTimeout(() => {
      if (!activeRef.current || sentThisListenRef.current) return;
      const text = pendingTranscriptRef.current.trim();
      if (text) {
        sentThisListenRef.current = true;
        void sendTurnRef.current(text);
      }
    }, 1500);
  }, [clearSilenceTimer]);

  const stt = useSpeechRecognition(
    useCallback(
      (finalText: string, interim: string) => {
        if (!activeRef.current || sentThisListenRef.current) return;
        const cleanFinal = finalText.trim();
        const cleanInterim = interim.trim();
        if (cleanFinal) {
          clearSilenceTimer();
          autoRetryRef.current = 0;
          pendingTranscriptRef.current = cleanFinal;
          setInterimText(cleanFinal);
          if (!sentThisListenRef.current) {
            sentThisListenRef.current = true;
            void sendTurnRef.current(cleanFinal);
          }
        } else if (cleanInterim) {
          autoRetryRef.current = 0;
          pendingTranscriptRef.current = cleanInterim;
          setInterimText(cleanInterim);
          // Kullanıcı konuşmayı bitirip 1.5 sn susarsa stopped olayını beklemeden otomatik gönder
          scheduleSilenceSend();
        }
      },
      [clearSilenceTimer, scheduleSilenceSend],
    ),
  );

  // STT doğal olarak durduysa: metin varsa gönder, yoksa 1 kez yeniden açmayı dene, yine olmazsa 'ready' (beklemede) göster
  const prevListeningRef = useRef(false);
  useEffect(() => {
    if (prevListeningRef.current && !stt.listening && activeRef.current && phase === "listening") {
      clearSilenceTimer();
      const text = pendingTranscriptRef.current.trim();
      if (text && !sentThisListenRef.current) {
        sentThisListenRef.current = true;
        void sendTurnRef.current(text);
      } else if (!sentThisListenRef.current) {
        if (autoRetryRef.current < 1) {
          autoRetryRef.current += 1;
          const runId = runIdRef.current;
          window.setTimeout(() => {
            if (activeRef.current && runId === runIdRef.current) {
              startListeningRef.current();
            }
          }, 350);
        } else {
          // Mikrofon gerçekten kapandı: kullanıcıya yalan yeşil ekran gösterme
          setPhase("ready");
        }
      }
    }
    prevListeningRef.current = stt.listening;
  }, [stt.listening, phase, clearSilenceTimer]);

  const beginListening = useCallback(() => {
    if (!activeRef.current) return;
    clearSilenceTimer();
    pendingTranscriptRef.current = "";
    sentThisListenRef.current = false;
    setInterimText("");
    setError(null);
    setPhase("listening");
    void stt.start();
  }, [stt, clearSilenceTimer]);

  startListeningRef.current = beginListening;

  const speakAndThenListen = useCallback(
    async (text: string, runId: number) => {
      if (!activeRef.current || runId !== runIdRef.current) return;
      autoRetryRef.current = 0;
      setPhase("speaking");
      await tts.speak(text);
      if (!activeRef.current || runId !== runIdRef.current) return;
      // Android AudioFocus'un temiz bırakılması ve yankı kaçmaması için kısa bekleme
      window.setTimeout(() => {
        if (activeRef.current && runId === runIdRef.current) {
          startListeningRef.current();
        }
      }, 450);
    },
    [tts],
  );

  const requestAIReply = useCallback(
    async (userText: string | null, runId: number) => {
      setPhase("thinking");
      setInterimText("");
      setError(null);

      const history = turnsRef.current.slice(-12).map((t) => ({ role: t.role, content: t.text }));

      if (userText) {
        const userTurn: LiveTurn = { id: nextIdRef.current++, role: "user", text: userText };
        setTurns((prev) => [...prev, userTurn]);
      }

      try {
        const res = await fetch("/api/live/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: topicRef.current,
            level: levelRef.current,
            message: userText ?? "",
            history,
          }),
        });
        const data = (await res.json()) as { reply?: string; error?: string };
        if (!activeRef.current || runId !== runIdRef.current) return;
        if (!res.ok || !data.reply) {
          setError(data.error || (isTr ? "Yanıt alınamadı. Tekrar deneyebilirsin." : "Could not get a reply. Please try again."));
          setPhase("idle");
          activeRef.current = false;
          return;
        }
        const assistantTurn: LiveTurn = { id: nextIdRef.current++, role: "assistant", text: data.reply };
        setTurns((prev) => [...prev, assistantTurn]);
        await speakAndThenListen(data.reply, runId);
      } catch {
        if (!activeRef.current || runId !== runIdRef.current) return;
        setError(isTr ? "Bağlantı hatası. İnternetini ve API ayarlarını kontrol et." : "Connection error. Check your internet and API settings.");
        setPhase("idle");
        activeRef.current = false;
      }
    },
    [isTr, speakAndThenListen],
  );

  sendTurnRef.current = async (text: string) => {
    stt.stop();
    const runId = runIdRef.current;
    await requestAIReply(text, runId);
  };

  const endCall = useCallback(() => {
    activeRef.current = false;
    runIdRef.current += 1;
    clearSilenceTimer();
    stt.stop();
    tts.stop();
    setInterimText("");
    setPhase("idle");
  }, [stt, tts, clearSilenceTimer]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      runIdRef.current += 1;
      clearSilenceTimer();
    };
  }, [clearSilenceTimer]);

  const startCall = useCallback(() => {
    if (needsSetup()) {
      setApiMissing(true);
      return;
    }
    if (!stt.supported) {
      setError(isTr ? "Bu cihazda konuşma tanıma (mikrofon) desteklenmiyor." : "Speech recognition is not supported on this device.");
      return;
    }
    activeRef.current = true;
    autoRetryRef.current = 0;
    const runId = ++runIdRef.current;
    setTurns([]);
    setInterimText("");
    setError(null);
    void requestAIReply(null, runId);
  }, [isTr, requestAIReply, stt.supported]);

  const handleOrbTap = useCallback(() => {
    if (phase === "idle") {
      startCall();
      return;
    }
    if (phase === "ready") {
      autoRetryRef.current = 0;
      beginListening();
      return;
    }
    if (phase === "speaking") {
      // Söz kesme: AI'yı sustur ve hemen dinlemeye geç
      runIdRef.current += 1;
      tts.stop();
      beginListening();
      return;
    }
    if (phase === "listening") {
      const text = pendingTranscriptRef.current.trim();
      if (text && !sentThisListenRef.current) {
        clearSilenceTimer();
        sentThisListenRef.current = true;
        void sendTurnRef.current(text);
      } else {
        autoRetryRef.current = 0;
        stt.stop();
        window.setTimeout(() => {
          if (activeRef.current) beginListening();
        }, 180);
      }
    }
  }, [phase, startCall, tts, beginListening, stt, clearSilenceTimer]);

  const handleTranslateLast = useCallback(async () => {
    const last = [...turns].reverse().find((t) => t.role === "assistant");
    if (!last || last.translation || translating) return;
    setTranslating(true);
    try {
      const res = await fetch("/api/live/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: last.text }),
      });
      const data = (await res.json()) as { translation?: string };
      if (res.ok && data.translation) {
        setTurns((prev) => prev.map((t) => (t.id === last.id ? { ...t, translation: data.translation } : t)));
      }
    } finally {
      setTranslating(false);
    }
  }, [turns, translating]);

  const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant");
  const isCallActive = phase !== "idle";
  const isActuallyListening = phase === "listening" && stt.listening;

  const statusText =
    phase === "listening"
      ? stt.listening
        ? isTr
          ? "Dinliyorum… Konuşabilirsin"
          : "Listening… Go ahead"
        : isTr
          ? "Mikrofon açılıyor…"
          : "Opening microphone…"
      : phase === "ready"
        ? isTr
          ? "Beklemede · Konuşmak için dokun"
          : "Paused · Tap to speak"
        : phase === "thinking"
          ? isTr
            ? "Düşünüyorum…"
            : "Thinking…"
          : phase === "speaking"
            ? isTr
              ? "Konuşuyorum… (sözünü kesmek için dokun)"
              : "Speaking… (tap to interrupt)"
            : isTr
              ? "Başlamak için dokun"
              : "Tap to start";

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 pb-[calc(var(--nav-bottom,5.5rem)+1rem)] sm:p-6">
      {/* Üst başlık */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              endCall();
              router.push("/");
            }}
            aria-label={isTr ? "Geri" : "Back"}
            className="bg-card ring-foreground/10 hover:bg-accent inline-flex size-9 items-center justify-center rounded-full ring-1 transition-colors"
          >
            <ArrowLeft className="size-4" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold leading-tight">
              {isTr ? "Canlı Sesli Sohbet" : "Live Voice Chat"}
            </h1>
            <p className="text-muted-foreground text-xs">
              {providerLabel
                ? isTr
                  ? `Çevrimiçi · ${providerLabel} · ${level}`
                  : `Online · ${providerLabel} · ${level}`
                : isTr
                  ? "API anahtarı gerekli"
                  : "API key required"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {LEVELS.map((lv) => (
            <button
              key={lv}
              type="button"
              disabled={isCallActive}
              onClick={() => setLevel(lv)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors",
                level === lv
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground ring-foreground/10 ring-1",
                isCallActive && "opacity-50",
              )}
            >
              {lv}
            </button>
          ))}
        </div>
      </div>

      {/* API yoksa kilitli bilgilendirme kartı */}
      {apiMissing ? (
        <section className="bg-card ring-primary/25 flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl p-6 text-center ring-1">
          <span className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-2xl">
            <KeyRound className="size-7" />
          </span>
          <div className="max-w-sm space-y-1.5">
            <h2 className="text-lg font-bold">
              {isTr ? "Ücretsiz API Anahtarı Gerekli" : "Free API Key Required"}
            </h2>
            <p className="text-muted-foreground text-sm">
              {isTr
                ? "Canlı sesli sohbet çevrimiçi çalışır. Ücretsiz ve çok hızlı Groq anahtarını (veya Gemini / OpenRouter) ekleyince otomatik aktif olur."
                : "Live voice chat runs online. Add a free, ultra-fast Groq key (or Gemini / OpenRouter) to activate it."}
            </p>
          </div>
          <Link href="/setup" className={cn(buttonVariants({ size: "lg" }), "rounded-full px-6")}>
            {isTr ? "API Ayarlarını Aç" : "Open API Settings"}
          </Link>
        </section>
      ) : (
        <>
          {/* Konu seçici */}
          <div className="flex flex-wrap gap-2">
            {TOPICS.map((item) => {
              const active = topic === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={isCallActive}
                  onClick={() => setTopic(item.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors",
                    active
                      ? "bg-primary text-primary-foreground ring-primary"
                      : "bg-card text-muted-foreground ring-foreground/10 hover:text-foreground",
                    isCallActive && "opacity-60",
                  )}
                >
                  <span aria-hidden>{item.icon}</span>
                  <span>{isTr ? item.tr : item.en}</span>
                </button>
              );
            })}
          </div>

          {(error || stt.error) && (
            <div className="rounded-2xl border border-red-300/60 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              {error || stt.error}
            </div>
          )}

          {/* Üst/orta canlı altyazı ve sohbet akışı */}
          <section className="flex min-h-0 flex-1 flex-col justify-end overflow-y-auto">
            {showCaptions && (turns.length > 0 || (phase === "listening" && interimText)) ? (
              <div className="bg-card/65 ring-foreground/10 flex max-h-full flex-col gap-2.5 overflow-y-auto rounded-3xl p-3.5 ring-1">
                {turns.map((t) => (
                  <div
                    key={t.id}
                    className={cn(
                      "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                      t.role === "user"
                        ? "bg-primary text-primary-foreground self-end"
                        : "bg-muted text-foreground self-start",
                    )}
                  >
                    <p>{t.text}</p>
                    {t.translation && (
                      <p className="text-muted-foreground mt-1 border-t border-current/10 pt-1 text-xs">
                        {t.translation}
                      </p>
                    )}
                  </div>
                ))}
                {phase === "listening" && interimText && (
                  <div className="bg-primary/20 text-foreground max-w-[88%] self-end rounded-2xl px-3.5 py-2 text-sm italic">
                    {interimText}
                  </div>
                )}
                <div ref={listEndRef} />
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
                <p className="text-muted-foreground max-w-xs text-sm">
                  {!isCallActive
                    ? isTr
                      ? "Bir konu ve seviye seçip alttaki mikrofona dokun. Yazmadan karşılıklı sesli konuşabilirsin."
                      : "Pick a topic and level, then tap the microphone below for a hands-free voice chat."
                    : !showCaptions
                      ? isTr
                        ? "Altyazı kapalı. Sadece sesli pratik yapıyorsun."
                        : "Captions are off. Voice-only practice mode."
                      : ""}
                </p>
              </div>
            )}
          </section>

          {/* Alt mikrofon ve kontrol dock'u (tek elle başparmak dostu) */}
          <section className="bg-card/85 ring-foreground/10 mt-auto flex flex-col items-center gap-3 rounded-3xl px-4 py-4 shadow-sm ring-1 backdrop-blur-md">
            <p className="text-center text-xs font-semibold text-foreground/85">{statusText}</p>

            <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-3">
              {/* Sol: Altyazı + Çevir */}
              <div className="flex items-center justify-start gap-2">
                <button
                  type="button"
                  onClick={() => setShowCaptions((v) => !v)}
                  aria-label={isTr ? "Altyazı" : "Captions"}
                  className={cn(
                    "inline-flex h-11 min-w-[3.4rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-[10px] font-semibold ring-1 transition-colors",
                    showCaptions
                      ? "bg-accent text-foreground ring-foreground/15"
                      : "bg-background text-muted-foreground ring-foreground/10",
                  )}
                >
                  <Captions className="size-4" />
                  <span>{isTr ? "Altyazı" : "Captions"}</span>
                </button>
                {lastAssistant && (
                  <button
                    type="button"
                    disabled={translating || Boolean(lastAssistant.translation)}
                    onClick={handleTranslateLast}
                    aria-label={isTr ? "Çevir" : "Translate"}
                    className="bg-background text-foreground ring-foreground/10 hover:bg-accent inline-flex h-11 min-w-[3.4rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-[10px] font-semibold ring-1 transition-colors disabled:opacity-45"
                  >
                    {translating ? <Loader2 className="size-4 animate-spin" /> : <Languages className="size-4" />}
                    <span>{isTr ? "Çevir" : "Translate"}</span>
                  </button>
                )}
              </div>

              {/* Merkez: Büyük canlı mikrofon küresi */}
              <button
                type="button"
                onClick={handleOrbTap}
                aria-label={statusText}
                className={cn(
                  "relative flex size-20 shrink-0 items-center justify-center rounded-full shadow-lg transition-all duration-300 active:scale-95",
                  phase === "idle" && "bg-primary text-primary-foreground shadow-primary/30",
                  isActuallyListening &&
                    "bg-emerald-500 text-white shadow-emerald-500/40 ring-8 ring-emerald-500/20 animate-pulse",
                  phase === "listening" &&
                    !stt.listening &&
                    "bg-emerald-600/80 text-white shadow-emerald-500/20",
                  phase === "ready" &&
                    "bg-muted text-foreground ring-4 ring-foreground/15 shadow-sm",
                  phase === "thinking" && "bg-amber-500 text-white shadow-amber-500/35",
                  phase === "speaking" &&
                    "bg-primary text-primary-foreground shadow-primary/45 ring-8 ring-primary/25",
                )}
              >
                {phase === "idle" && <Mic className="size-8" />}
                {phase === "listening" && <Mic className="size-8" />}
                {phase === "ready" && <Mic className="size-8 opacity-75" />}
                {phase === "thinking" && <Loader2 className="size-8 animate-spin" />}
                {phase === "speaking" && <Volume2 className="size-8" />}
              </button>

              {/* Sağ: Bitir */}
              <div className="flex items-center justify-end gap-2">
                {isCallActive && (
                  <button
                    type="button"
                    onClick={endCall}
                    aria-label={isTr ? "Bitir" : "End"}
                    className="inline-flex h-11 min-w-[3.4rem] flex-col items-center justify-center gap-0.5 rounded-2xl bg-red-600 px-2.5 text-[10px] font-semibold text-white shadow-sm transition-colors hover:bg-red-700"
                  >
                    <PhoneOff className="size-4" />
                    <span>{isTr ? "Bitir" : "End"}</span>
                  </button>
                )}
              </div>
            </div>

            {!stt.supported && (
              <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <MicOff className="size-3.5" />
                {isTr ? "Mikrofon tanıma bu cihazda kullanılamıyor." : "Microphone recognition is unavailable on this device."}
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
