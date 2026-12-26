import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Captions,
  Check,
  History,
  KeyRound,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Volume2,
  X,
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
type LiveMistake = { original: string; corrected: string; type: string; explanationTr: string };
type LiveHistoryItem = { id: number; topic: string; userTurns: number; preview: string; createdAt: string };

const TOPICS: { id: TopicId; icon: string; tr: string; en: string; descTr: string; descEn: string }[] = [
  { id: "free", icon: "💬", tr: "Serbest Sohbet", en: "Free Chat", descTr: "Günlük konular", descEn: "Everyday topics" },
  { id: "cafe", icon: "☕", tr: "Kafe", en: "Cafe", descTr: "Sipariş & sohbet", descEn: "Ordering drinks" },
  { id: "travel", icon: "✈️", tr: "Seyahat", en: "Travel", descTr: "Havalimanı & otel", descEn: "Airport & hotel" },
  { id: "job", icon: "💼", tr: "İş Görüşmesi", en: "Job Interview", descTr: "Mülakat pratiği", descEn: "Interview practice" },
];

const LEVELS = ["A1", "A2", "B1", "B2"] as const;

const SILENCE_STORAGE_KEY = "learngu.live.silenceMs";
const SILENCE_OPTIONS = [
  { value: 1500, labelTr: "1.5 sn", labelEn: "1.5s" },
  { value: 2500, labelTr: "2.5 sn", labelEn: "2.5s" },
  { value: 4000, labelTr: "4 sn", labelEn: "4s" },
  { value: 0, labelTr: "Manuel", labelEn: "Manual" },
] as const;

function readSavedSilenceMs(): number {
  try {
    const raw = Number(localStorage.getItem(SILENCE_STORAGE_KEY));
    if (SILENCE_OPTIONS.some((o) => o.value === raw)) return raw;
  } catch {
    // yoksay
  }
  return 1500;
}

function VoiceWaveBars({ active, className }: { active: boolean; className?: string }) {
  const heights = ["h-4", "h-7", "h-10", "h-7", "h-4"];
  const delays = ["0ms", "140ms", "280ms", "180ms", "60ms"];
  return (
    <div className={cn("flex items-center justify-center gap-1.5", className)} aria-hidden>
      {heights.map((h, i) => (
        <span
          key={i}
          style={active ? { animationDelay: delays[i] } : undefined}
          className={cn(
            "w-1.5 rounded-full bg-current transition-all duration-300",
            h,
            active ? "live-wave-bar" : "opacity-80",
          )}
        />
      ))}
    </div>
  );
}

export function LivePage() {
  const router = useRouter();
  const locale = useLocale();
  const isTr = locale === "tr";

  const [apiMissing, setApiMissing] = useState<boolean>(() => needsSetup());
  const [providerLabel, setProviderLabel] = useState<string | null>(() => activeProviderLabel());
  const [topic, setTopic] = useState<TopicId>("free");
  const [level, setLevel] = useState<string>("A2");
  const [showLevelPicker, setShowLevelPicker] = useState(false);
  const [phase, setPhase] = useState<LivePhase>("idle");
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [interimText, setInterimText] = useState("");
  const [showCaptions, setShowCaptions] = useState(true);
  const [showTranslations, setShowTranslations] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translatingId, setTranslatingId] = useState<number | null>(null);
  const [silenceMs, setSilenceMsState] = useState<number>(() => readSavedSilenceMs());
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<LiveHistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryMistakes, setSummaryMistakes] = useState<LiveMistake[]>([]);
  const [summarySaved, setSummarySaved] = useState(false);
  const [addedMistakeIdx, setAddedMistakeIdx] = useState<Record<number, boolean>>({});
  const [sayOpen, setSayOpen] = useState(false);
  const [sayInput, setSayInput] = useState("");
  const [sayBusy, setSayBusy] = useState(false);
  const [sayResult, setSayResult] = useState<{ phrase: string; noteTr: string } | null>(null);

  const activeRef = useRef(false);
  const runIdRef = useRef(0);
  const translateGenRef = useRef(0);
  const nextIdRef = useRef(1);
  const turnsRef = useRef<LiveTurn[]>([]);
  const topicRef = useRef<TopicId>(topic);
  const levelRef = useRef<string>(level);
  const silenceMsRef = useRef<number>(silenceMs);
  const pendingTranscriptRef = useRef("");
  const sentThisListenRef = useRef(false);
  const silenceTimerRef = useRef<number | null>(null);
  const autoRetryRef = useRef(0);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  turnsRef.current = turns;
  topicRef.current = topic;
  levelRef.current = level;
  silenceMsRef.current = silenceMs;

  const setSilenceMs = useCallback((ms: number) => {
    setSilenceMsState(ms);
    try {
      localStorage.setItem(SILENCE_STORAGE_KEY, String(ms));
    } catch {
      // yoksay
    }
  }, []);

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
    const delay = silenceMsRef.current;
    if (delay <= 0) return;
    silenceTimerRef.current = window.setTimeout(() => {
      if (!activeRef.current || sentThisListenRef.current) return;
      const text = pendingTranscriptRef.current.trim();
      if (text) {
        sentThisListenRef.current = true;
        void sendTurnRef.current(text);
      }
    }, delay);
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
          scheduleSilenceSend();
        }
      },
      [clearSilenceTimer, scheduleSilenceSend],
    ),
  );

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
          setError(
            data.error ||
              (isTr ? "Yanıt alınamadı. Tekrar deneyebilirsin." : "Could not get a reply. Please try again."),
          );
          setPhase("idle");
          activeRef.current = false;
          return;
        }
        const assistantTurn: LiveTurn = { id: nextIdRef.current++, role: "assistant", text: data.reply };
        setTurns((prev) => [...prev, assistantTurn]);
        await speakAndThenListen(data.reply, runId);
      } catch {
        if (!activeRef.current || runId !== runIdRef.current) return;
        setError(
          isTr
            ? "Bağlantı hatası. İnternetini ve API ayarlarını kontrol et."
            : "Connection error. Check your internet and API settings.",
        );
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

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/live/history");
      if (!res.ok) return;
      const data = (await res.json()) as { items?: LiveHistoryItem[] };
      setHistory(data.items ?? []);
    } catch {
      // sessiz geç
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const addMistakeToCards = useCallback(
    async (idx: number, m: LiveMistake) => {
      if (addedMistakeIdx[idx]) return;
      try {
        const res = await fetch("/api/cards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            word: m.corrected,
            back: `${isTr ? "Doğrusu" : "Correction"}: ${m.original}`,
            example: "",
            source: "mistake",
          }),
        });
        if (res.ok) {
          setAddedMistakeIdx((prev) => ({ ...prev, [idx]: true }));
        }
      } catch {
        // sessiz geç
      }
    },
    [addedMistakeIdx, isTr],
  );

  const endCall = useCallback(
    (skipSummary = false) => {
      const snapshot = turnsRef.current;
      const userCount = snapshot.filter((t) => t.role === "user").length;
      activeRef.current = false;
      runIdRef.current += 1;
      translateGenRef.current += 1;
      clearSilenceTimer();
      stt.stop();
      tts.stop();
      setInterimText("");
      setTranslating(false);
      setTranslatingId(null);
      setPhase("idle");

      if (!skipSummary && userCount >= 2) {
        setSummaryOpen(true);
        setSummaryLoading(true);
        setSummaryMistakes([]);
        setSummarySaved(false);
        setAddedMistakeIdx({});
        void fetch("/api/live/finish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: topicRef.current,
            turns: snapshot.map((t) => ({ role: t.role, text: t.text })),
          }),
        })
          .then(async (res) => {
            if (!res.ok) return;
            const data = (await res.json()) as { saved?: boolean; mistakes?: LiveMistake[] };
            setSummarySaved(Boolean(data.saved));
            setSummaryMistakes(data.mistakes ?? []);
            if (data.saved) void loadHistory();
          })
          .catch(() => {})
          .finally(() => setSummaryLoading(false));
      }
    },
    [stt, tts, clearSilenceTimer, loadHistory],
  );

  useEffect(() => {
    return () => {
      activeRef.current = false;
      runIdRef.current += 1;
      translateGenRef.current += 1;
      clearSilenceTimer();
    };
  }, [clearSilenceTimer]);

  const startCall = useCallback(() => {
    if (needsSetup()) {
      setApiMissing(true);
      return;
    }
    if (!stt.supported) {
      setError(
        isTr
          ? "Bu cihazda konuşma tanıma (mikrofon) desteklenmiyor."
          : "Speech recognition is not supported on this device.",
      );
      return;
    }
    setShowLevelPicker(false);
    activeRef.current = true;
    autoRetryRef.current = 0;
    translateGenRef.current += 1;
    setTranslating(false);
    setTranslatingId(null);
    setShowTranslations(false);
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

  const handleSlowReplay = useCallback(
    async (text: string) => {
      if (!activeRef.current) return;
      clearSilenceTimer();
      const runId = ++runIdRef.current;
      stt.stop();
      tts.stop();
      setInterimText("");
      setPhase("speaking");
      await tts.speak(text, undefined, 0.75);
      if (!activeRef.current || runId !== runIdRef.current) return;
      setPhase("ready");
    },
    [clearSilenceTimer, stt, tts],
  );

  const untranslatedCount = turns.filter((t) => !t.translation).length;
  const hasAnyTranslation = turns.some((t) => Boolean(t.translation));

  const handleTranslateOne = useCallback(
    async (turn: LiveTurn) => {
      if (turn.translation) {
        setShowTranslations(true);
        return;
      }
      if (translating || translatingId !== null) return;
      const gen = translateGenRef.current;
      setShowTranslations(true);
      setTranslatingId(turn.id);
      try {
        const res = await fetch("/api/live/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: turn.text }),
        });
        if (translateGenRef.current !== gen) return;
        if (res.status === 429) {
          setError(
            isTr
              ? "Hız sınırına ulaşıldı (429). Biraz sonra tekrar dene."
              : "Rate limit reached (429). Try again shortly.",
          );
          return;
        }
        const data = (await res.json()) as { translation?: string };
        if (translateGenRef.current !== gen) return;
        if (res.ok && data.translation) {
          const trText = data.translation;
          setTurns((prev) => prev.map((t) => (t.id === turn.id ? { ...t, translation: trText } : t)));
        }
      } catch {
        // Sessiz geç
      } finally {
        if (translateGenRef.current === gen) {
          setTranslatingId(null);
        }
      }
    },
    [translating, translatingId, isTr],
  );

  const handleTranslateAll = useCallback(async () => {
    if (turns.length === 0 || translating) return;
    const missing = turns.filter((t) => !t.translation);
    // Tüm mesajlar zaten çevrilmişse sadece göster/gizle geçişi yap
    if (missing.length === 0) {
      setShowTranslations((v) => !v);
      return;
    }
    const gen = ++translateGenRef.current;
    setShowTranslations(true);
    setTranslating(true);
    try {
      for (const turn of missing) {
        if (translateGenRef.current !== gen) break;
        setTranslatingId(turn.id);
        try {
          const res = await fetch("/api/live/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: turn.text }),
          });
          if (translateGenRef.current !== gen) break;
          if (res.status === 429) {
            setError(
              isTr
                ? "Hız sınırına ulaşıldı (429). Kalan mesajları biraz sonra çevirebilirsin."
                : "Rate limit reached (429). You can translate the remaining messages shortly.",
            );
            break;
          }
          if (!res.ok) continue;
          const data = (await res.json()) as { translation?: string };
          if (translateGenRef.current !== gen) break;
          if (data.translation) {
            const trText = data.translation;
            setTurns((prev) => prev.map((t) => (t.id === turn.id ? { ...t, translation: trText } : t)));
          }
        } catch {
          if (translateGenRef.current !== gen) break;
        }
      }
    } finally {
      if (translateGenRef.current === gen) {
        setTranslating(false);
        setTranslatingId(null);
      }
    }
  }, [turns, translating, isTr]);

  const isCallActive = phase !== "idle";
  const isActuallyListening = phase === "listening" && stt.listening;
  const activeTopic = TOPICS.find((t) => t.id === topic) ?? TOPICS[0];

  const statusText =
    phase === "listening"
      ? stt.listening
        ? isTr
          ? "Dinliyorum…"
          : "Listening…"
        : isTr
          ? "Mikrofon açılıyor…"
          : "Opening microphone…"
      : phase === "ready"
        ? isTr
          ? "Beklemede · Devam etmek için küreye dokun"
          : "Paused · Tap the orb to continue"
        : phase === "thinking"
          ? isTr
            ? "Düşünüyorum…"
            : "Thinking…"
          : phase === "speaking"
            ? isTr
              ? "Konuşuyorum · Kesmek için dokun"
              : "Speaking · Tap to interrupt"
            : isTr
              ? "Başlamak için dokun"
              : "Tap to start";

  // Duruma göre yumuşak arka plan ambient glow
  const ambientBg = isActuallyListening
    ? "bg-[radial-gradient(60%_45%_at_50%_35%,oklch(0.68_0.16_158/0.20),transparent_72%)]"
    : phase === "thinking"
      ? "bg-[radial-gradient(60%_45%_at_50%_35%,oklch(0.75_0.16_75/0.18),transparent_72%)]"
      : "brand-glow";

  return (
    <main
      className={cn(
        "relative flex min-h-dvh w-full flex-1 flex-col transition-colors duration-500",
        "pb-[calc(1.25rem+env(safe-area-inset-bottom))]",
        ambientBg,
      )}
    >
      {/* Tam ekran çağrı üst çubuğu */}
      <header className="mx-auto flex w-full max-w-lg items-center justify-between gap-2 px-4 pt-3 pb-2">
        <button
          type="button"
          onClick={() => {
            endCall(true);
            router.push("/");
          }}
          aria-label={isTr ? "Geri" : "Back"}
          className="bg-card/80 ring-foreground/10 hover:bg-accent inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-1 backdrop-blur-md transition-colors"
        >
          <ArrowLeft className="size-4.5" />
        </button>

        <div className="min-w-0 text-center">
          <h1 className="truncate text-[15px] font-extrabold leading-tight">
            {isCallActive ? (isTr ? activeTopic.tr : activeTopic.en) : isTr ? "Canlı Sohbet" : "Live Chat"}
          </h1>
          <p className="text-muted-foreground mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium">
            <span
              aria-hidden
              className={cn(
                "size-1.5 rounded-full",
                apiMissing ? "bg-amber-500" : isActuallyListening ? "bg-emerald-500" : "bg-primary",
              )}
            />
            <span>{providerLabel ? `${providerLabel} · ${level}` : isTr ? "API gerekli" : "API required"}</span>
          </p>
        </div>

        <button
          type="button"
          disabled={isCallActive}
          onClick={() => setShowLevelPicker((v) => !v)}
          className={cn(
            "bg-card/80 ring-foreground/10 hover:bg-accent inline-flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-xs font-extrabold ring-1 backdrop-blur-md transition-colors",
            isCallActive && "opacity-60",
          )}
        >
          {level}
        </button>
      </header>

      {/* İsteğe bağlı açılan seviye seçici (üst barı temiz tutar) */}
      {showLevelPicker && !isCallActive && (
        <div className="mx-auto mb-1 flex w-full max-w-lg justify-center px-4">
          <div className="bg-card/90 ring-foreground/10 inline-flex items-center gap-1 rounded-full p-1 ring-1 backdrop-blur-md">
            {LEVELS.map((lv) => (
              <button
                key={lv}
                type="button"
                onClick={() => {
                  setLevel(lv);
                  setShowLevelPicker(false);
                }}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors",
                  level === lv ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {lv}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* API anahtarı yoksa */}
      {apiMissing ? (
        <section className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
          <span className="bg-primary/12 text-primary flex size-16 items-center justify-center rounded-3xl">
            <KeyRound className="size-8" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-xl font-extrabold">
              {isTr ? "Ücretsiz API Anahtarı Gerekli" : "Free API Key Required"}
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {isTr
                ? "Canlı sesli sohbet çevrimiçi çalışır. Ücretsiz ve çok hızlı Groq anahtarını ekleyince otomatik aktif olur."
                : "Live voice chat runs online. Add a free, ultra-fast Groq key to activate it."}
            </p>
          </div>
          <Link href="/setup" className={cn(buttonVariants({ size: "lg" }), "rounded-full px-7")}>
            {isTr ? "API Ayarlarını Aç" : "Open API Settings"}
          </Link>
        </section>
      ) : !isCallActive ? (
        /* ── ÇAĞRI ÖNCESİ: Sakin, dengeli, modern davet ekranı ── */
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between px-5 pt-2">
          <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6">
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden
                className="bg-primary/15 live-ring-expand pointer-events-none absolute size-36 rounded-full"
              />
              <button
                type="button"
                onClick={handleOrbTap}
                aria-label={statusText}
                className="bg-primary text-primary-foreground live-orb-breathe relative flex size-32 items-center justify-center rounded-full shadow-[0_18px_45px_-12px_oklch(0.5_0.235_283/0.65)] transition-transform active:scale-95"
              >
                <VoiceWaveBars active={false} />
              </button>
            </div>
            <div className="text-center">
              <p className="text-lg font-extrabold">{statusText}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                {isTr ? "Yazmadan, karşılıklı sesli pratik yap" : "Hands-free back-and-forth speaking practice"}
              </p>
            </div>
            {(error || stt.error) && (
              <div className="w-full rounded-2xl border border-red-300/60 bg-red-50 px-3.5 py-2.5 text-center text-xs font-medium text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                {error || stt.error}
              </div>
            )}
          </div>

          {/* 2x2 düzenli konu kartları */}
          <section className="flex flex-col gap-2.5 pb-2">
            <div className="grid grid-cols-2 gap-2.5">
              {TOPICS.map((item) => {
                const active = topic === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTopic(item.id)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-2xl p-2.5 text-left ring-1 transition-all active:scale-[0.98]",
                      active
                        ? "bg-primary/10 ring-primary shadow-sm"
                        : "bg-card/85 ring-foreground/10 hover:bg-accent/60 backdrop-blur-sm",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl text-base",
                        active ? "bg-primary/15" : "bg-muted",
                      )}
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-bold leading-tight">{isTr ? item.tr : item.en}</span>
                      <span className="text-muted-foreground block truncate text-[11px]">
                        {isTr ? item.descTr : item.descEn}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {/* Sessizlik bekleme süresi seçici */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-muted-foreground text-[11px] font-semibold">
                {isTr ? "Otomatik gönder" : "Auto-send"}
              </span>
              <div className="bg-card/85 ring-foreground/10 inline-flex items-center gap-0.5 rounded-full p-0.5 ring-1 backdrop-blur-sm">
                {SILENCE_OPTIONS.map((opt) => {
                  const selected = silenceMs === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSilenceMs(opt.value)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors",
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {isTr ? opt.labelTr : opt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>
            {history.length > 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-[11px] font-semibold"
                >
                  <History className="size-3.5" />
                  <span>
                    {isTr ? `Son Sohbetler (${history.length})` : `Recent Chats (${history.length})`}
                  </span>
                </button>
                {showHistory && (
                  <div className="mt-2 flex max-h-36 flex-col gap-1.5 overflow-y-auto">
                    {history.map((h) => {
                      const tMeta = TOPICS.find((x) => x.id === h.topic) ?? TOPICS[0];
                      return (
                        <div
                          key={h.id}
                          className="bg-card/80 ring-foreground/8 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] ring-1"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">
                              {tMeta.icon} {isTr ? tMeta.tr : tMeta.en} · {h.userTurns} {isTr ? "tur" : "turns"}
                            </p>
                            {h.preview && (
                              <p className="text-muted-foreground truncate">“{h.preview}”</p>
                            )}
                          </div>
                          <span className="text-muted-foreground shrink-0 text-[10px]">
                            {new Date(h.createdAt).toLocaleDateString(isTr ? "tr-TR" : "en-US", {
                              day: "numeric",
                              month: "short",
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {!stt.supported && (
              <p className="text-muted-foreground flex items-center justify-center gap-1.5 pt-1 text-xs">
                <MicOff className="size-3.5" />
                {isTr ? "Mikrofon tanıma bu cihazda kullanılamıyor." : "Speech recognition unavailable on this device."}
              </p>
            )}
          </section>
        </div>
      ) : (
        /* ── ÇAĞRI AKTİF: Tam ekran Gemini Live / ChatGPT Voice deneyimi ── */
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between px-5">
          {/* Canlı ses küresi + durum */}
          <div className="flex flex-col items-center gap-3 pt-4 pb-2">
            <div className="relative flex items-center justify-center">
              {(isActuallyListening || phase === "speaking") && (
                <span
                  aria-hidden
                  className={cn(
                    "live-ring-expand pointer-events-none absolute size-28 rounded-full",
                    isActuallyListening ? "bg-emerald-500/25" : "bg-primary/25",
                  )}
                />
              )}
              <button
                type="button"
                onClick={handleOrbTap}
                aria-label={statusText}
                className={cn(
                  "relative flex size-24 items-center justify-center rounded-full shadow-xl transition-all duration-300 active:scale-95",
                  isActuallyListening &&
                    "bg-emerald-500 text-white shadow-emerald-500/40",
                  phase === "listening" &&
                    !stt.listening &&
                    "bg-emerald-600/80 text-white shadow-emerald-500/20",
                  phase === "ready" &&
                    "bg-card text-foreground ring-foreground/15 ring-2 shadow-md",
                  phase === "thinking" && "bg-amber-500 text-white shadow-amber-500/35",
                  phase === "speaking" &&
                    "bg-primary text-primary-foreground live-orb-breathe shadow-[0_14px_36px_-10px_oklch(0.5_0.235_283/0.65)]",
                )}
              >
                {phase === "thinking" ? (
                  <Loader2 className="size-8 animate-spin" />
                ) : phase === "ready" ? (
                  <Mic className="size-8 opacity-80" />
                ) : (
                  <VoiceWaveBars active={isActuallyListening || phase === "speaking"} />
                )}
              </button>
            </div>

            <p className="text-foreground/85 text-center text-xs font-semibold tracking-wide">
              {statusText}
            </p>

            {(error || stt.error) && (
              <div className="w-full rounded-2xl border border-red-300/60 bg-red-50 px-3.5 py-2 text-center text-xs font-medium text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                {error || stt.error}
              </div>
            )}
          </div>

          {/* Çerçevesiz, ferah canlı altyazı akışı */}
          <section className="flex min-h-0 flex-1 flex-col justify-end overflow-y-auto py-3">
            {showCaptions ? (
              <div className="flex max-h-[46dvh] flex-col gap-3 overflow-y-auto px-1 pt-5 pb-1 [mask-image:linear-gradient(to_bottom,transparent_0,black_24px,black_100%)]">
                {turns.map((t) => {
                  const isTranslatingThis = translatingId === t.id;
                  const isUser = t.role === "user";
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "max-w-[88%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed",
                        isUser
                          ? "bg-primary text-primary-foreground self-end rounded-br-md shadow-sm"
                          : "bg-card/85 text-foreground ring-foreground/8 self-start rounded-bl-md ring-1 backdrop-blur-sm",
                      )}
                    >
                      <p>{t.text}</p>
                      {showTranslations && t.translation && (
                        <p
                          className={cn(
                            "mt-1.5 border-t pt-1.5 text-xs",
                            isUser
                              ? "border-white/20 text-primary-foreground/85"
                              : "border-current/10 text-muted-foreground",
                          )}
                        >
                          {t.translation}
                        </p>
                      )}
                      <div
                        className={cn(
                          "mt-1.5 flex items-center gap-2",
                          isUser ? "justify-end" : "justify-start",
                        )}
                      >
                        {!isUser && (
                          <button
                            type="button"
                            onClick={() => void handleSlowReplay(t.text)}
                            aria-label={isTr ? "Yavaş tekrarla (0.75x)" : "Replay slowly (0.75x)"}
                            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium transition-colors"
                          >
                            <Volume2 className="size-3" />
                            <span>0.75x</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={translating || (translatingId !== null && !isTranslatingThis)}
                          onClick={() => void handleTranslateOne(t)}
                          aria-label={isTr ? "Bu mesajı çevir" : "Translate this message"}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-40",
                            isUser
                              ? "text-primary-foreground/75 hover:text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {isTranslatingThis ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Languages className="size-3" />
                          )}
                          <span>{isTr ? "Çevir" : "Translate"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
                {phase === "listening" && interimText && (
                  <div className="bg-primary/18 text-foreground max-w-[88%] self-end rounded-2xl rounded-br-md px-4 py-2 text-sm italic">
                    {interimText}
                  </div>
                )}
                <div ref={listEndRef} />
              </div>
            ) : (
              <p className="text-muted-foreground my-auto text-center text-xs">
                {isTr ? "Altyazı kapalı · Yalnızca sesli mod" : "Captions off · Audio-only mode"}
              </p>
            )}
          </section>

          {/* M3: Düşünme süresi çipleri & Nasıl Derim? */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => {
                setSayResult(null);
                setSayInput("");
                setSayOpen(true);
              }}
              className="bg-primary/12 text-primary ring-primary/25 hover:bg-primary/20 shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 transition-colors"
            >
              {isTr ? "Nasıl derim?" : "How to say?"}
            </button>
            {["Well, actually…", "Let me think…", "I mean…", "Could you repeat?"].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  if (activeRef.current) void handleSlowReplay(chip);
                }}
                className="bg-card/80 text-muted-foreground ring-foreground/10 hover:text-foreground shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium ring-1 backdrop-blur-sm transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Simetrik, çerçevesiz dairesel çağrı kontrolleri */}
          <footer className="flex items-center justify-center gap-6 pt-3 pb-1">
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowCaptions((v) => !v)}
                aria-label={isTr ? "Altyazı" : "Captions"}
                className={cn(
                  "inline-flex size-14 items-center justify-center rounded-full ring-1 backdrop-blur-md transition-all active:scale-95",
                  showCaptions
                    ? "bg-foreground text-background ring-foreground"
                    : "bg-card/85 text-foreground ring-foreground/12",
                )}
              >
                <Captions className="size-5" />
              </button>
              <span className="text-muted-foreground text-[11px] font-medium">
                {isTr ? "Altyazı" : "Captions"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                disabled={turns.length === 0 || translating}
                onClick={handleTranslateAll}
                aria-label={isTr ? "Tümünü çevir" : "Translate all"}
                className={cn(
                  "inline-flex size-14 items-center justify-center rounded-full ring-1 backdrop-blur-md transition-all active:scale-95 disabled:opacity-40",
                  showTranslations && hasAnyTranslation && untranslatedCount === 0
                    ? "bg-primary text-primary-foreground ring-primary"
                    : "bg-card/85 text-foreground ring-foreground/12 hover:bg-accent",
                )}
              >
                {translating ? <Loader2 className="size-5 animate-spin" /> : <Languages className="size-5" />}
              </button>
              <span className="text-muted-foreground text-[11px] font-medium">
                {isTr ? "Çevir" : "Translate"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={() => endCall(false)}
                aria-label={isTr ? "Bitir" : "End"}
                className="inline-flex size-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-red-500/30 transition-all hover:bg-red-600 active:scale-95"
              >
                {turns.length > 0 ? <PhoneOff className="size-5" /> : <X className="size-5" />}
              </button>
              <span className="text-muted-foreground text-[11px] font-medium">
                {isTr ? "Bitir" : "End"}
              </span>
            </div>
          </footer>
        </div>
      )}

      {/* Oturum Sonu Hata Radarı (M2) */}
      {summaryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="bg-card ring-foreground/10 flex max-h-[85dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-3xl p-5 shadow-2xl ring-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">
                {isTr ? "Oturum Sonu · Hata Radarı" : "Session Summary · Mistake Radar"}
              </h2>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                aria-label={isTr ? "Kapat" : "Close"}
                className="text-muted-foreground hover:text-foreground inline-flex size-8 items-center justify-center rounded-full"
              >
                <X className="size-4" />
              </button>
            </div>
            {summaryLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-8 text-sm">
                <Loader2 className="size-4 animate-spin" />
                <span>
                  {isTr ? "Konuşman kaydediliyor ve hatalar taranıyor…" : "Saving chat & scanning mistakes…"}
                </span>
              </div>
            ) : (
              <>
                <p className="text-muted-foreground text-xs">
                  {summarySaved
                    ? isTr
                      ? "Konuşman geçmişe kaydedildi."
                      : "Your conversation was saved to history."
                    : isTr
                      ? "Özet oluşturulamadı."
                      : "Could not build summary."}
                </p>
                {summaryMistakes.length === 0 ? (
                  <p className="rounded-2xl bg-emerald-500/10 p-3.5 text-center text-sm font-medium text-emerald-800 dark:text-emerald-300">
                    {isTr
                      ? "Harika! Bu oturumda belirgin bir hata yakalanmadı."
                      : "Great job! No major mistakes stood out in this session."}
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {summaryMistakes.map((m, idx) => {
                      const added = Boolean(addedMistakeIdx[idx]);
                      return (
                        <div
                          key={idx}
                          className="bg-muted/50 ring-foreground/8 flex flex-col gap-1.5 rounded-2xl p-3 text-xs ring-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="leading-snug">
                                <span className="text-red-600 line-through dark:text-red-400">{m.original}</span>
                                <span className="text-muted-foreground mx-1.5">→</span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  {m.corrected}
                                </span>
                              </p>
                              {m.explanationTr && (
                                <p className="text-muted-foreground leading-relaxed">{m.explanationTr}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={added}
                              onClick={() => void addMistakeToCards(idx, m)}
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                                added
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : "bg-card ring-foreground/15 hover:bg-accent ring-1",
                              )}
                            >
                              {added ? <Check className="size-3" /> : <Plus className="size-3" />}
                              <span>{added ? (isTr ? "Eklendi" : "Added") : isTr ? "Kart" : "Card"}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSummaryOpen(false)}
                  className={cn(buttonVariants({ size: "lg" }), "mt-1 w-full rounded-full")}
                >
                  {isTr ? "Tamam" : "Done"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* M3: Nasıl Derim? */}
      {sayOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="bg-card ring-foreground/10 flex w-full max-w-md flex-col gap-3 rounded-3xl p-5 shadow-2xl ring-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold">
                {isTr ? "Nasıl derim?" : "How do I say this?"}
              </h2>
              <button
                type="button"
                onClick={() => setSayOpen(false)}
                aria-label={isTr ? "Kapat" : "Close"}
                className="text-muted-foreground hover:text-foreground inline-flex size-8 items-center justify-center rounded-full"
              >
                <X className="size-4" />
              </button>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const q = sayInput.trim();
                if (!q || sayBusy) return;
                setSayBusy(true);
                setSayResult(null);
                void fetch("/api/live/say", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ textTr: q }),
                })
                  .then(async (res) => {
                    if (!res.ok) return;
                    const data = (await res.json()) as { phrase?: string; noteTr?: string };
                    if (data.phrase) {
                      setSayResult({ phrase: data.phrase, noteTr: data.noteTr ?? "" });
                    }
                  })
                  .catch(() => {})
                  .finally(() => setSayBusy(false));
              }}
            >
              <input
                type="text"
                value={sayInput}
                onChange={(e) => setSayInput(e.target.value)}
                placeholder={isTr ? "Türkçe ne demek istiyorsun?" : "What do you want to say?"}
                className="bg-muted/60 ring-foreground/10 min-w-0 flex-1 rounded-full px-4 py-2 text-sm outline-none ring-1 focus:ring-2 focus:ring-primary"
                autoFocus
              />
              <button
                type="submit"
                disabled={sayBusy || !sayInput.trim()}
                className={cn(buttonVariants({ size: "sm" }), "shrink-0 rounded-full px-4")}
              >
                {sayBusy ? <Loader2 className="size-4 animate-spin" /> : isTr ? "Çevir" : "Ask"}
              </button>
            </form>
            {sayResult && (
              <div className="bg-primary/8 ring-primary/20 flex flex-col gap-2 rounded-2xl p-3.5 ring-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-base font-bold leading-snug">{sayResult.phrase}</p>
                  <button
                    type="button"
                    onClick={() => void tts.speak(sayResult.phrase, undefined, 0.85)}
                    aria-label={isTr ? "Dinle" : "Listen"}
                    className="bg-card ring-foreground/10 hover:bg-accent inline-flex size-8 shrink-0 items-center justify-center rounded-full ring-1"
                  >
                    <Volume2 className="size-4" />
                  </button>
                </div>
                {sayResult.noteTr && <p className="text-muted-foreground text-xs">{sayResult.noteTr}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
