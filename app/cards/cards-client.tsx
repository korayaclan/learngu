"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, BookOpen, Loader2, MessageCircle, Square, Trash2, Volume2, X } from "lucide-react";
import { useIntlLocale, useT } from "@/components/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { useStudyTimer } from "@/hooks/use-study-timer";
import { api } from "@/lib/api-client";
import type { CardDTO, QueueDTO } from "@/lib/card-types";
import type { Grade } from "@/lib/typing";
import { cn } from "@/lib/utils";
import { TypingCard } from "./typing-card";

const RATINGS = [
  { value: 1, key: "1", className: "border-red-300 hover:bg-red-50 dark:hover:bg-red-950" },
  { value: 2, key: "2", className: "border-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950" },
  { value: 3, key: "3", className: "border-green-300 hover:bg-green-50 dark:hover:bg-green-950" },
  { value: 4, key: "4", className: "border-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950" },
] as const;

type Mode = "flip" | "typing";

/** Kart tamamlama döngüsü sayfa başına tek kopya çalışır (ekran yeniden bağlansa da). */
let enrichRunning = false;
const MODE_KEY = "cards.mode";
const MODE_EVENT = "cards:mode";

function subscribeMode(cb: () => void) {
  window.addEventListener(MODE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(MODE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Çalışma biçimi tarayıcıda hatırlanır (sunucuda her zaman "flip"). */
function useMode(): [Mode, (m: Mode) => void] {
  const mode = useSyncExternalStore(
    subscribeMode,
    () => (localStorage.getItem(MODE_KEY) === "typing" ? "typing" : "flip"),
    () => "flip" as const,
  );
  const set = useCallback((m: Mode) => {
    localStorage.setItem(MODE_KEY, m);
    window.dispatchEvent(new Event(MODE_EVENT));
  }, []);
  return [mode, set];
}

export function CardsClient() {
  const m = useT();
  const t = m.cards;
  const [queue, setQueue] = useState<QueueDTO | null>(null);
  // "Gösterildi" durumu karta bağlı: yeni kart gelince kendiliğinden kapanır.
  const [revealedId, setRevealedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tts = useSpeechSynthesis("af_heart");
  const [mode, setMode] = useMode();
  const [enrichLeft, setEnrichLeft] = useState(0);
  useStudyTimer("vocab");
  const card = queue?.card ?? null;
  const revealed = card !== null && revealedId === card.id;
  const reveal = useCallback(() => setRevealedId(card?.id ?? null), [card]);

  const load = useCallback(async () => {
    try {
      setQueue(await api<QueueDTO>("/api/cards"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    api<QueueDTO>("/api/cards")
      .then(setQueue)
      .catch((e: Error) => setError(e.message));
  }, []);

  // Yeni kart gelince (ayar açıksa) kelimeyi seslendir. Yazarak modda okunmaz: cevabı söylemiş olur.
  const cardId = card?.id;
  const cardFront = card?.front;
  const { autoRead, speak } = tts;
  useEffect(() => {
    if (cardFront && autoRead && mode === "flip") speak(cardFront);
  }, [cardId, cardFront, autoRead, speak, mode]);

  // Emojisi ya da örnek cümle çevirisi eksik kartlar arka planda tamamlanır. Döngü ekrandan
  // bağımsız sürer (React geliştirme modunda efekt iki kez çalışır); durum yalnızca ekran açıkken güncellenir.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    if (!enrichRunning) {
      enrichRunning = true;
      (async () => {
        for (let round = 0; round < 50; round++) {
          const { remaining } = await api<{ remaining: number }>("/api/cards/enrich", { method: "POST" });
          if (mounted.current) setEnrichLeft(remaining);
          if (remaining === 0) break;
          // Her grup sonrası kuyruğu yenile: o anki kartın emojisi ve çevirisi hemen görünsün
          if (mounted.current) setQueue(await api<QueueDTO>("/api/cards"));
        }
      })()
        .catch(() => mounted.current && setEnrichLeft(0)) // emoji ve çeviri olmadan da çalışır
        .finally(() => {
          enrichRunning = false;
        });
    }
    return () => {
      mounted.current = false;
    };
  }, []);

  const rate = useCallback(
    async (rating: Grade, typing?: { typed: string }) => {
      if (!card || busy) return;
      setBusy(true);
      setError(null);
      try {
        setQueue(
          await api<QueueDTO>(`/api/cards/${card.id}/review`, {
            method: "POST",
            body: JSON.stringify({ rating, typing }),
          }),
        );
        setRevealedId(null);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [card, busy],
  );

  async function remove() {
    if (!card || !confirm(t.confirmDelete(card.front))) return;
    try {
      setQueue(await api<QueueDTO>(`/api/cards/${card.id}`, { method: "DELETE" }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Klavye: Boşluk/Enter = göster, 1-4 = puanla (yazarak modda kendi kısayolları var)
  useEffect(() => {
    if (mode !== "flip") return;
    function onKey(e: KeyboardEvent) {
      if (!card || (e.target as HTMLElement).closest("input, textarea")) return;
      if (!revealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        reveal();
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        rate(Number(e.key) as 1 | 2 | 3 | 4);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, revealed, rate, reveal, mode]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">{t.title}</h1>
        {queue && (
          <div className="flex items-center gap-1 text-sm">
            <Badge variant="outline" className="border-red-300" title={t.learning}>
              {queue.counts.learning}
            </Badge>
            <Badge variant="outline" className="border-green-300" title={t.due}>
              {queue.counts.review}
            </Badge>
            <Badge variant="outline" className="border-blue-300" title={t.newToday}>
              {queue.counts.new}
            </Badge>
            <span className="text-muted-foreground ml-1 text-xs">
              {t.newCount(queue.newToday, queue.newLimit)}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div role="radiogroup" aria-label={t.typing.modeLabel} className="bg-muted inline-flex rounded-lg p-1 text-sm">
          {(["flip", "typing"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={mode === v}
              onClick={() => setMode(v)}
              className={cn(
                "rounded-md px-3 py-1 font-medium transition-colors",
                mode === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v === "flip" ? `🃏 ${t.typing.modeFlip}` : `⌨️ ${t.typing.modeTyping}`}
            </button>
          ))}
        </div>
        {queue && queue.totalCards > 0 && (
          <Link href="/cards/words" className="text-muted-foreground hover:text-foreground text-sm font-medium underline">
            {t.list.open(queue.totalCards)}
          </Link>
        )}
      </div>
      {enrichLeft > 0 && (
        <p className="text-muted-foreground -mt-2 animate-pulse text-xs">{t.typing.enriching(enrichLeft)}</p>
      )}

      {error && (
        <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
          {error}
        </div>
      )}

      {!queue ? (
        <p className="text-muted-foreground">{m.common.loading}</p>
      ) : card && mode === "typing" ? (
        <Card className="relative">
          <button
            type="button"
            onClick={remove}
            aria-label={t.delete}
            title={t.delete}
            className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-full transition-colors"
          >
            <Trash2 className="size-4" />
          </button>
          <CardContent className="flex flex-col items-center gap-4 px-4 py-8 text-center sm:px-6">
            <TypingCard key={card.id} card={card} tts={tts} busy={busy} onRate={rate} />
          </CardContent>
        </Card>
      ) : card ? (
        <FlipCard
          key={card.id}
          card={card}
          revealed={revealed}
          busy={busy}
          tts={tts}
          onToggleFlip={() => setRevealedId((prev) => (prev === card.id ? null : card.id))}
          onRate={rate}
          onDelete={remove}
        />
      ) : (
        <EmptyState queue={queue} />
      )}

      <AddWord onAdded={load} />
      <StarterDecks onImported={load} defaultOpen={!queue || queue.totalCards === 0} />
    </main>
  );
}

const SWIPE_TIP_KEY = "learngu.cards.swipeTipSeen";
const SWIPE_THRESHOLD = 85;

function CardSymbol({ front, emoji }: { front: string; emoji: string | null }) {
  if (emoji) {
    return (
      <span className="text-4xl leading-none" aria-hidden>
        {emoji}
      </span>
    );
  }
  const letter = (front.trim()[0] ?? "?").toLocaleLowerCase("en");
  return (
    <span
      aria-hidden
      className="bg-primary/12 text-primary ring-primary/20 inline-flex size-12 items-center justify-center rounded-full text-xl font-bold ring-1"
    >
      {letter}
    </span>
  );
}

function FlipCard({
  card,
  revealed,
  busy,
  tts,
  onToggleFlip,
  onRate,
  onDelete,
}: {
  card: CardDTO;
  revealed: boolean;
  busy: boolean;
  tts: ReturnType<typeof useSpeechSynthesis>;
  onToggleFlip: () => void;
  onRate: (rating: Grade) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const t = useT().cards;
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [flying, setFlying] = useState<"left" | "right" | null>(null);
  const [showTip, setShowTip] = useState(() => {
    try {
      return localStorage.getItem(SWIPE_TIP_KEY) !== "1";
    } catch {
      return false;
    }
  });

  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    locked: "horizontal" | "vertical" | null;
    moved: boolean;
  } | null>(null);

  const dismissTip = useCallback(() => {
    setShowTip(false);
    try {
      localStorage.setItem(SWIPE_TIP_KEY, "1");
    } catch {
      // yoksay
    }
  }, []);

  function isInteractiveTarget(target: EventTarget | null) {
    return target instanceof HTMLElement && Boolean(target.closest("button, a, input, textarea, select"));
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (busy || flying) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      locked: null,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || busy || flying) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (!g.locked) {
      if (window.getSelection()?.toString().trim()) {
        g.locked = "vertical";
        g.moved = true;
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.locked = "horizontal";
        g.moved = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // yoksay
        }
      } else if (Math.abs(dy) > 10) {
        g.locked = "vertical";
        return;
      } else {
        return;
      }
    }

    if (g.locked === "horizontal") {
      setDragX(dx);
    }
  }

  function finishGesture(e: React.PointerEvent<HTMLDivElement>, cancelled = false) {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;
    setIsDragging(false);

    if (!cancelled && g.locked === "horizontal") {
      if (dragX <= -SWIPE_THRESHOLD) {
        dismissTip();
        setFlying("left");
        setDragX(-360);
        window.setTimeout(() => {
          void onRate(1).finally(() => {
            setFlying(null);
            setDragX(0);
          });
        }, 160);
        return;
      }
      if (dragX >= SWIPE_THRESHOLD) {
        dismissTip();
        setFlying("right");
        setDragX(360);
        window.setTimeout(() => {
          void onRate(3).finally(() => {
            setFlying(null);
            setDragX(0);
          });
        }, 160);
        return;
      }
      setDragX(0);
      return;
    }

    setDragX(0);
    const hasSelection = Boolean(window.getSelection()?.toString().trim());
    if (!cancelled && !g.moved && !hasSelection && !isInteractiveTarget(e.target)) {
      onToggleFlip();
    }
  }

  const swipeRatio = Math.min(1, Math.abs(dragX) / SWIPE_THRESHOLD);
  const swipeDir = dragX < -18 ? "left" : dragX > 18 ? "right" : null;

  return (
    <div className="flex flex-col gap-2">
      <div
        className="flip-scene relative select-none"
        style={{
          touchAction: "pan-y",
          transform: `translateX(${dragX}px) rotate(${dragX * 0.04}deg)`,
          opacity: flying ? 0 : 1,
          transition: isDragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
      >
        {swipeDir === "left" && (
          <div
            style={{ opacity: swipeRatio }}
            className="pointer-events-none absolute top-4 right-4 z-20 rounded-full border-2 border-red-400 bg-red-50/95 px-3 py-1 text-xs font-bold text-red-600 shadow-sm dark:bg-red-950/90 dark:text-red-300"
          >
            {t.swipeAgain}
          </div>
        )}
        {swipeDir === "right" && (
          <div
            style={{ opacity: swipeRatio }}
            className="pointer-events-none absolute top-4 left-4 z-20 rounded-full border-2 border-green-500 bg-green-50/95 px-3 py-1 text-xs font-bold text-green-700 shadow-sm dark:bg-green-950/90 dark:text-green-300"
          >
            {t.swipeGood}
          </div>
        )}

        <div className={cn("flip-inner", revealed && "is-flipped")}>
          {/* Ön yüz */}
          <Card
            className={cn(
              "flip-face relative cursor-pointer transition-shadow",
              !revealed ? "pointer-events-auto" : "pointer-events-none",
              swipeDir === "left" && "ring-2 ring-red-400/70",
              swipeDir === "right" && "ring-2 ring-green-500/70",
            )}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void onDelete();
              }}
              aria-label={t.delete}
              title={t.delete}
              className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-full transition-colors"
            >
              <Trash2 className="size-4" />
            </button>
            <CardContent className="flex min-h-64 flex-col items-center justify-center gap-4 py-8 text-center">
              <CardSymbol front={card.front} emoji={card.emoji} />
              <div className="flex items-center gap-3">
                <span data-speak className="cursor-text text-3xl font-semibold select-text">
                  {card.front}
                </span>
                <SpeakIcon text={card.front} tts={tts} t={t} />
              </div>
              <Badge variant="secondary">{t.sources[card.source] ?? card.source}</Badge>
              <p className="text-muted-foreground mt-2 text-xs font-medium">{t.tapToFlip}</p>
            </CardContent>
          </Card>

          {/* Arka yüz */}
          <Card
            className={cn(
              "flip-face flip-back relative cursor-pointer transition-shadow",
              revealed ? "pointer-events-auto" : "pointer-events-none",
              swipeDir === "left" && "ring-2 ring-red-400/70",
              swipeDir === "right" && "ring-2 ring-green-500/70",
            )}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void onDelete();
              }}
              aria-label={t.delete}
              title={t.delete}
              className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-full transition-colors"
            >
              <Trash2 className="size-4" />
            </button>
            {(() => {
              const mWarn = card.back.match(/^(.*?)\s*\(\s*(⚠️[^)]+)\)\s*$/);
              const cleanMeaning = mWarn ? mWarn[1].trim() : card.back;
              const trapNote = mWarn ? mWarn[2].trim() : null;
              return (
                <CardContent className="flex min-h-64 flex-col items-center justify-center gap-3.5 py-7 text-center">
                  <div className="flex items-center gap-2">
                    <span data-speak className="text-muted-foreground cursor-text text-base font-semibold select-text">
                      {card.front}
                    </span>
                    <SpeakIcon text={card.front} tts={tts} t={t} />
                  </div>
                  <p className="text-2xl font-bold leading-snug">{cleanMeaning}</p>
                  {card.example && (
                    <div className="bg-muted/50 flex w-full flex-col gap-1 rounded-xl px-3 py-2.5">
                      <p className="text-foreground/90 flex items-start justify-center gap-2 text-sm italic">
                        <span data-speak className="cursor-text select-text">{card.example}</span>
                        <SpeakIcon text={card.example} tts={tts} t={t} />
                      </p>
                      {card.exampleTr && <p className="text-muted-foreground text-xs">{card.exampleTr}</p>}
                    </div>
                  )}
                  {trapNote && (
                    <div className="w-full rounded-xl bg-amber-500/12 px-3 py-1.5 text-xs font-medium text-amber-900 ring-1 ring-amber-500/25 dark:text-amber-200">
                      {trapNote}
                    </div>
                  )}
                  <div className="border-border/60 grid w-full grid-cols-4 gap-2 border-t pt-3.5">
                    {RATINGS.map((r) => (
                      <button
                        key={r.value}
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onRate(r.value);
                        }}
                        className={cn(
                          "flex flex-col items-center rounded-lg border-2 px-1 py-2 text-sm transition-colors disabled:opacity-50",
                          r.className,
                        )}
                      >
                        <span className="font-medium">{t.ratings[r.value]}</span>
                        <span className="text-muted-foreground text-xs">{card.intervals[r.value]}</span>
                      </button>
                    ))}
                  </div>
                  <p className="text-muted-foreground text-center text-[11px] leading-snug">
                    {t.ratings[1] === "Tekrar"
                      ? "Unuttuysan «Tekrar», zorlanıp doğru bildiysen «Zor» seç."
                      : `Choose “${t.ratings[1]}” if forgotten; “${t.ratings[2]}” only if recalled with effort.`}
                  </p>
                </CardContent>
              );
            })()}
          </Card>
        </div>
      </div>

      {showTip && (
        <div className="bg-muted/70 text-muted-foreground flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
          <span>{t.swipeHint}</span>
          <button
            type="button"
            onClick={dismissTip}
            aria-label="Kapat"
            className="text-muted-foreground hover:text-foreground inline-flex size-5 shrink-0 items-center justify-center rounded-full"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function EmptyState({ queue }: { queue: QueueDTO }) {
  const t = useT().cards;
  const intl = useIntlLocale();
  if (queue.totalCards === 0) {
    return (
      <Card className="border-primary/25 bg-gradient-to-b from-primary/[0.06] to-card dark:from-primary/15 dark:to-card">
        <CardContent className="flex flex-col items-center gap-3.5 py-7 text-center">
          <div className="bg-primary/15 text-primary ring-primary/20 flex size-12 items-center justify-center rounded-2xl ring-1">
            <MessageCircle className="size-6" aria-hidden />
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-lg font-bold">{t.emptyTitle}</p>
            <p className="text-muted-foreground max-w-sm text-sm leading-relaxed">{t.emptyDesc}</p>
          </div>
          <div className="flex w-full flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href="/speak"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-auto min-h-11 rounded-full px-5 py-2.5 shadow-[0_8px_20px_-8px_oklch(0.5_0.235_283/0.65)]",
              )}
            >
              <MessageCircle className="size-4 shrink-0" aria-hidden />
              <span>{t.emptyStartSpeaking}</span>
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>
            <Link
              href="/read"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "border-primary/25 bg-background/80 h-auto min-h-11 rounded-full px-4 py-2.5",
              )}
            >
              <BookOpen className="text-primary size-4 shrink-0" aria-hidden />
              <span>{t.emptyStartReading}</span>
            </Link>
          </div>
          <p className="text-muted-foreground/80 pt-0.5 text-xs">{t.emptyManualTip}</p>
        </CardContent>
      </Card>
    );
  }
  const next = queue.nextDueAt ? new Date(queue.nextDueAt) : null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 py-8 text-center">
        <p className="text-lg font-medium">{t.doneTitle}</p>
        <p className="text-muted-foreground text-sm">
          {next
            ? t.nextReview(next.toLocaleString(intl, { weekday: "long", hour: "2-digit", minute: "2-digit" }))
            : t.newWordsHere}
          {queue.newToday >= queue.newLimit && t.limitReached}
        </p>
      </CardContent>
    </Card>
  );
}

function AddWord({ onAdded }: { onAdded: () => void }) {
  const m = useT();
  const t = m.cards;
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleWordChange(raw: string) {
    const eqIdx = raw.indexOf("=");
    if (eqIdx >= 0) {
      setWord(raw.slice(0, eqIdx).toLocaleLowerCase("en") + raw.slice(eqIdx));
    } else {
      setWord(raw.toLocaleLowerCase("en"));
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!word.trim() || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const card = await api<{ front: string; back: string; created: boolean }>("/api/cards", {
        method: "POST",
        body: JSON.stringify({ word }),
      });
      setResult(card.created ? `✓ ${card.front} — ${card.back}` : t.alreadyThere(card.front));
      setWord("");
      onAdded();
    } catch (err) {
      const msg = (err as Error).message;
      if (!/iptal|cancel/i.test(msg)) setError(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} className="flex flex-col gap-2 rounded-lg border p-3">
      <label htmlFor="new-word" className="text-sm font-medium">
        {t.addWord}
      </label>
      <div className="flex gap-2">
        <Input
          id="new-word"
          value={word}
          onChange={(e) => handleWordChange(e.target.value)}
          placeholder={t.placeholder}
          disabled={busy}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <Button type="submit" disabled={!word.trim() || busy}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {busy ? m.common.adding : t.add}
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">{t.aiFills}</p>
      {result && <p className="text-sm">{result}</p>}
      {error && <p className="text-destructive text-sm">{error}</p>}
    </form>
  );
}

function SpeakIcon({
  text,
  tts,
  t,
}: {
  text: string;
  tts: ReturnType<typeof useSpeechSynthesis>;
  t: { stopReading: string; readAloud: string };
}) {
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
      className="text-muted-foreground hover:text-foreground shrink-0"
      aria-label={active ? t.stopReading : t.readAloud}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : active ? (
        <Square className="size-3.5 fill-current" aria-hidden />
      ) : (
        <Volume2 className="size-4" aria-hidden />
      )}
    </button>
  );
}

type StarterDeckDTO = {
  id: string;
  icon: string;
  titleTr: string;
  titleEn: string;
  descTr: string;
  descEn: string;
  total: number;
  installed: number;
};

function StarterDecks({ onImported, defaultOpen }: { onImported: () => void; defaultOpen: boolean }) {
  const m = useT();
  const isTr = m.cards.ratings[1] === "Tekrar";
  const [open, setOpen] = useState(defaultOpen);
  const [decks, setDecks] = useState<StarterDeckDTO[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  const loadDecks = useCallback(async () => {
    try {
      const res = await api<{ decks: StarterDeckDTO[] }>("/api/cards/starter");
      setDecks(res.decks ?? []);
    } catch {
      // Upstream Next.js sunucusunda bu uç nokta olmayabilir; sessizce gizle
      setDecks([]);
    }
  }, []);

  useEffect(() => {
    if (open) void loadDecks();
  }, [open, loadDecks]);

  async function importDeck(deck: StarterDeckDTO) {
    if (busyId) return;
    setBusyId(deck.id);
    setNotice(null);
    try {
      const res = await api<{ added: number; total: number }>("/api/cards/starter", {
        method: "POST",
        body: JSON.stringify({ deckId: deck.id }),
      });
      setNotice(
        isTr
          ? `${deck.icon} ${deck.titleTr}: ${res.added} yeni kart eklendi.`
          : `${deck.icon} ${deck.titleEn}: ${res.added} new cards added.`,
      );
      await loadDecks();
      onImported();
    } catch {
      setNotice(isTr ? "Deste yüklenemedi." : "Could not load deck.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between gap-2 text-left text-sm font-medium"
      >
        <span>
          📦 {isTr ? "Çevrimdışı Başlangıç Desteleri" : "Offline Starter Decks"}
        </span>
        <span className="text-muted-foreground text-xs">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <>
          <p className="text-muted-foreground text-xs">
            {isTr
              ? "API anahtarı gerekmeden tek dokunuşla ekle · Türkçe konuşanlara özel 120 kart."
              : "Add in one tap with no API key required · 120 Turkish→English cards."}
          </p>
          {decks.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {decks.map((d) => {
                const done = d.installed >= d.total;
                const loading = busyId === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={done || Boolean(busyId)}
                    onClick={() => void importDeck(d)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors disabled:opacity-65",
                      done ? "bg-muted/50" : "hover:bg-accent/60",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span aria-hidden className="text-lg leading-none">
                        {d.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold leading-tight">
                          {isTr ? d.titleTr : d.titleEn}
                        </p>
                        <p className="text-muted-foreground truncate text-[11px]">
                          {isTr ? d.descTr : d.descEn}
                        </p>
                      </div>
                    </div>
                    <span className="text-muted-foreground shrink-0 text-[11px] font-semibold tabular-nums">
                      {loading ? "…" : done ? "✓" : `${d.installed}/${d.total}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {notice && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>}
        </>
      )}
    </section>
  );
}
