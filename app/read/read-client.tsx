"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, ChevronRight, Loader2, Pause, Play, RotateCcw, Volume2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SwipeDeleteRow } from "@/components/ui/swipe-delete-row";
import { ThemedSelect } from "@/components/ui/themed-select";
import { useLocale, useT } from "@/components/i18n-provider";
import { usePassagePlayer } from "@/hooks/use-passage-player";
import { useStudyTimer } from "@/hooks/use-study-timer";
import { api } from "@/lib/api-client";
import { INTL_LOCALE } from "@/lib/i18n";
import type { CompletedReadingDTO, ReadingDTO, ReadingStateDTO } from "@/lib/reading-types";
import { cn } from "@/lib/utils";

const SPEEDS: { value: number; label: "slow" | "normal" | "fast" }[] = [
  { value: 0.8, label: "slow" },
  { value: 0.9, label: "normal" },
  { value: 1.05, label: "fast" },
];

function toCompletedReadingSummary(r: ReadingDTO): CompletedReadingDTO {
  return {
    id: r.id,
    date: r.date,
    topic: r.topic,
    topicLabel: r.topicLabel,
    titleEn: r.titleEn,
    titleTr: r.titleTr,
    score: r.score ?? 0,
    total: r.questions.length,
  };
}

function localDayKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ReadClient() {
  const m = useT();
  const [state, setState] = useState<ReadingStateDTO | null>(null);
  const [reading, setReading] = useState<ReadingDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadingReadingId, setLoadingReadingId] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  useStudyTimer("listening");

  useEffect(() => {
    api<ReadingStateDTO>("/api/read")
      .then((s) => {
        setState(s);
        setReading(s.reading);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  async function create(topic: string) {
    setCreating(true);
    setError(null);
    try {
      setReading(await api<ReadingDTO>("/api/read", { method: "POST", body: JSON.stringify({ topic }) }));
      setChoosing(false);
      setReviewing(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const msg = (e as Error).message;
      if (!/iptal|cancel/i.test(msg)) setError(msg);
    } finally {
      setCreating(false);
    }
  }

  async function openCompleted(id: number) {
    setLoadingReadingId(id);
    setError(null);
    try {
      const r = await api<ReadingDTO>(`/api/read/${id}`);
      setReading(r);
      setReviewing(true);
      setChoosing(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingReadingId(null);
    }
  }

  async function deleteCompleted(id: number) {
    setError(null);
    const prevList = state?.completedReadings ?? [];
    setState((prev) =>
      prev ? { ...prev, completedReadings: prev.completedReadings.filter((c) => c.id !== id) } : prev,
    );
    try {
      await api(`/api/read/${id}`, { method: "DELETE" });
    } catch (e) {
      setState((prev) => (prev ? { ...prev, completedReadings: prevList } : prev));
      setError((e as Error).message);
    }
  }

  async function cancelActiveReading() {
    if (!reading || !window.confirm(m.lesson.confirmCancel)) return;
    setError(null);
    const id = reading.id;
    try {
      await api(`/api/read/${id}`, { method: "DELETE" });
      setReading(null);
      setChoosing(false);
      setReviewing(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function handleReadingChange(updated: ReadingDTO) {
    setReading((prev) =>
      prev?.id === updated.id ? { ...updated, answers: { ...prev.answers, ...updated.answers } } : updated,
    );
    if (updated.score !== null) {
      setState((prev) => {
        if (!prev) return prev;
        const summary = toCompletedReadingSummary(updated);
        const rest = (prev.completedReadings ?? []).filter((c) => c.id !== updated.id);
        return { ...prev, completedReadings: [summary, ...rest] };
      });
    }
  }

  function backToReadHome() {
    setReading(null);
    setReviewing(false);
    setChoosing(false);
    window.scrollTo({ top: 0 });
  }

  const isCompletedView = Boolean(reading && (reviewing || reading.score !== null));
  const showChooser = state && (!reading || choosing);
  const completedReadings = state?.completedReadings ?? [];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">{m.read.title}</h1>
        {reading && !choosing && (
          <div className="flex flex-wrap items-center gap-2">
            <Score reading={reading} />
            {isCompletedView ? (
              <Button variant="outline" size="xs" onClick={backToReadHome}>
                {m.read.backToReadings}
              </Button>
            ) : (
              <>
                <Button variant="outline" size="xs" onClick={() => setChoosing(true)}>
                  {m.lesson.changeTopic}
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={cancelActiveReading}
                  className="text-muted-foreground hover:text-destructive"
                >
                  {m.lesson.cancelSession}
                </Button>
                <Link
                  href="/"
                  title={m.lesson.exitHint}
                  className={buttonVariants({ variant: "ghost", size: "xs" })}
                >
                  {m.lesson.exit}
                </Link>
              </>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="border-destructive/50 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
          {error}
        </div>
      )}
      {!state && !error && <p className="text-muted-foreground">{m.common.loading}</p>}

      {reading && !choosing && (
        <ReadingView
          key={reading.id}
          reading={reading}
          onChange={handleReadingChange}
          onError={setError}
          onNew={backToReadHome}
        />
      )}

      {showChooser && (
        <>
          <TopicChooser
            state={state}
            creating={creating}
            onCreate={create}
            onCancel={reading && reading.score === null ? () => setChoosing(false) : undefined}
          />
          {completedReadings.length > 0 && (
            <CompletedReadingsList
              readings={completedReadings}
              loadingId={loadingReadingId}
              disabled={creating}
              onSelect={openCompleted}
              onDelete={deleteCompleted}
            />
          )}
        </>
      )}
    </main>
  );
}

function CompletedReadingsList({
  readings,
  loadingId,
  disabled,
  onSelect,
  onDelete,
}: {
  readings: CompletedReadingDTO[];
  loadingId: number | null;
  disabled: boolean;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
}) {
  const m = useT();
  const locale = useLocale();
  const todayKey = localDayKey(0);
  const yesterdayKey = localDayKey(-1);

  function formatDate(dateKey: string) {
    if (dateKey === todayKey) return m.lesson.today;
    if (dateKey === yesterdayKey) return m.lesson.yesterday;
    const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return dateKey;
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return d.toLocaleDateString(INTL_LOCALE[locale], { day: "numeric", month: "short" });
  }

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">{m.read.completedReadings}</h2>
          <span className="text-muted-foreground text-xs">{readings.length}</span>
        </div>
        <span className="text-muted-foreground text-[11px]">{m.lesson.swipeToDeleteHint}</span>
      </div>
      <div className="flex flex-col gap-2">
        {readings.map((item) => {
          const pct = item.total > 0 ? item.score / item.total : 0;
          const scoreTone =
            pct >= 0.7
              ? "bg-green-500/15 text-green-700 dark:text-green-300"
              : pct >= 0.5
                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                : "bg-muted text-muted-foreground";
          const isLoading = loadingId === item.id;
          return (
            <SwipeDeleteRow
              key={item.id}
              disabled={disabled || loadingId !== null}
              onSelect={() => onSelect(item.id)}
              onDelete={() => onDelete(item.id)}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <CheckCircle2 className="size-4 shrink-0 text-green-600 dark:text-green-400" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.titleEn}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {item.topicLabel} · {formatDate(item.date)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", scoreTone)}>
                  {item.score}/{item.total}
                </span>
                {isLoading ? (
                  <Loader2 className="text-primary size-4 animate-spin" aria-hidden />
                ) : (
                  <ChevronRight className="text-muted-foreground size-4" aria-hidden />
                )}
              </div>
            </SwipeDeleteRow>
          );
        })}
      </div>
    </section>
  );
}

function Score({ reading }: { reading: ReadingDTO }) {
  const answered = Object.keys(reading.answers).length;
  const correct = Object.values(reading.answers).filter((a) => a.correct).length;
  return (
    <span className="text-muted-foreground text-sm">
      {answered}/{reading.questions.length} · ✓ {correct}
    </span>
  );
}

function TopicChooser({
  state,
  creating,
  onCreate,
  onCancel,
}: {
  state: ReadingStateDTO;
  creating: boolean;
  onCreate: (topic: string) => void;
  onCancel?: () => void;
}) {
  const m = useT();
  const t = m.read;
  const [topic, setTopic] = useState(state.suggestedTopic);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{onCancel ? t.newText : t.todays}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">
          {t.introBefore}
          <b>{t.listen}</b>
          {t.introMiddle}
          <b>{t.readWord}</b>
          {t.introAfter}
        </p>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{t.topic}</span>
          <ThemedSelect
            title={t.topic}
            value={topic}
            onChange={setTopic}
            disabled={creating}
            options={state.topics.map((o) => ({
              value: o.key,
              label: o.label,
              badge: o.key === state.suggestedTopic ? t.suggested.replace(/^\s*—\s*/, "") : undefined,
            }))}
          />
        </div>
        <div className="flex gap-2">
          <Button className="flex-1" size="lg" onClick={() => onCreate(topic)} disabled={creating}>
            {creating && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {creating ? t.preparing : t.prepare}
          </Button>
          {onCancel && (
            <Button variant="outline" size="lg" onClick={onCancel} disabled={creating}>
              {m.common.cancel}
            </Button>
          )}
        </div>
        {creating && (
          <p className="bg-muted/60 text-muted-foreground rounded-lg px-3 py-2 text-xs">{t.preparingHint}</p>
        )}
      </CardContent>
    </Card>
  );
}

function highlightWord(text: string, query: string) {
  const clean = query.trim();
  if (!clean) return text;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(re);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark
        key={i}
        className="bg-primary/20 text-primary ring-primary/35 rounded-md px-1 py-0.5 font-bold ring-1"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

function ReadingView({
  reading,
  onChange,
  onError,
  onNew,
}: {
  reading: ReadingDTO;
  onChange: (r: ReadingDTO) => void;
  onError: (msg: string | null) => void;
  onNew: () => void;
}) {
  const t = useT().read;
  const isTr = useLocale() === "tr";
  const player = usePassagePlayer(reading.paragraphs, reading.voice);
  const [showSubs, setShowSubs] = useState(true);
  const [showListeningEarly, setShowListeningEarly] = useState(false);
  const [selectedWord, setSelectedWord] = useState("");
  const listening = reading.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.part === "listening");
  const readingQs = reading.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.part === "reading");
  const done = reading.score !== null;
  const hasAnyListeningAnswer = listening.some(({ i }) => Boolean(reading.answers[i]));
  const listeningOpen = reading.revealed || player.finished || showListeningEarly || hasAnyListeningAnswer;

  useEffect(() => {
    const onSelect = (e: Event) => {
      const val = (e as CustomEvent<string>).detail;
      setSelectedWord(typeof val === "string" ? val : "");
    };
    window.addEventListener("learngu:word-selected", onSelect);
    return () => window.removeEventListener("learngu:word-selected", onSelect);
  }, []);

  const activeIdx = player.position;
  const prevSentence = activeIdx > 0 ? player.chunks[activeIdx - 1]?.text : null;
  const currSentence = activeIdx >= 0 ? player.chunks[activeIdx]?.text : player.chunks[0]?.text ?? null;
  const nextSentence = activeIdx >= 0 ? player.chunks[activeIdx + 1]?.text : player.chunks[1]?.text ?? null;

  async function reveal() {
    onError(null);
    try {
      onChange(await api<ReadingDTO>(`/api/read/${reading.id}/reveal`, { method: "POST" }));
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Card className="brand-glow overflow-hidden">
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="bg-accent text-accent-foreground rounded-full px-2.5 py-1 font-semibold">
              {reading.topicLabel}
            </span>
            <span className="text-muted-foreground ring-foreground/10 rounded-full px-2.5 py-1 font-semibold ring-1">
              {reading.level}
            </span>
          </div>
          <div>
            <h2 data-speak className="text-2xl font-extrabold">
              {reading.titleEn}
            </h2>
            {reading.revealed && <p className="text-muted-foreground text-sm">{reading.titleTr}</p>}
          </div>
          <Player player={player} />

          {/* Canlı cümle bazlı altyazı şeridi (üst/alt buzlu geçişli) */}
          <div className="bg-card/85 ring-foreground/[0.07] relative flex flex-col gap-2 overflow-hidden rounded-2xl p-3.5 ring-1 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-[11px] font-semibold uppercase tracking-wide">
                {isTr ? "Altyazı" : "Subtitles"}
                {activeIdx >= 0 && player.chunks.length > 0 && ` · ${activeIdx + 1}/${player.chunks.length}`}
              </span>
              <button
                type="button"
                onClick={() => setShowSubs((v) => !v)}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition-colors",
                  showSubs
                    ? "bg-primary/10 text-primary ring-primary/30"
                    : "text-muted-foreground ring-foreground/10 hover:text-foreground",
                )}
              >
                {showSubs ? (isTr ? "Açık" : "On") : isTr ? "Kapalı" : "Off"}
              </button>
            </div>
            {showSubs ? (
              <div className="relative flex min-h-24 flex-col justify-center gap-2 overflow-hidden py-1 text-center">
                <div
                  aria-hidden
                  className="from-card/95 via-card/50 pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b to-transparent backdrop-blur-[1px]"
                />
                {prevSentence && (
                  <p className="text-muted-foreground/50 line-clamp-1 text-xs blur-[0.4px] transition-all">
                    {prevSentence}
                  </p>
                )}
                {currSentence && (
                  <p
                    data-speak
                    className="bg-primary/[0.07] text-foreground relative z-20 mx-auto max-w-full rounded-xl px-3 py-1.5 text-[17px] font-bold leading-snug"
                  >
                    {highlightWord(currSentence, selectedWord)}
                  </p>
                )}
                {nextSentence && (
                  <p className="text-muted-foreground/50 line-clamp-1 text-xs blur-[0.4px] transition-all">
                    {nextSentence}
                  </p>
                )}
                <div
                  aria-hidden
                  className="from-card/95 via-card/50 pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t to-transparent backdrop-blur-[1px]"
                />
              </div>
            ) : (
              <p className="text-muted-foreground py-4 text-center text-xs">
                {isTr ? "Sadece dinleme modu · Altyazı gizli" : "Audio-only mode · Subtitles hidden"}
              </p>
            )}
          </div>

          {!reading.revealed && (
            <p className="text-muted-foreground text-sm">
              {player.finished ? t.listened : t.listenFirst}
            </p>
          )}
        </CardContent>
      </Card>

      <Section step={1} title={t.listeningQuestions} hint={reading.revealed ? undefined : t.opensAfter}>
        {listeningOpen ? (
          listening.map(({ i }) => (
            <Question key={i} reading={reading} index={i} onChange={onChange} onError={onError} />
          ))
        ) : (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-start gap-2.5">
              <p className="text-muted-foreground text-sm">
                {isTr
                  ? "Dinlemeye odaklanman için sorular okuma bitince otomatik açılır."
                  : "Questions reveal automatically when listening finishes so you can focus."}
              </p>
              <Button variant="outline" size="sm" onClick={() => setShowListeningEarly(true)}>
                {isTr ? "Soruları şimdi göster" : "Show questions now"}
              </Button>
            </CardContent>
          </Card>
        )}
      </Section>

      {reading.revealed ? (
        <>
          <Section step={2} title={t.text} hint={t.textHint}>
            <Card>
              <CardContent className="flex flex-col gap-4">
                {reading.paragraphs.map((p, i) => {
                  const paraChunks = player.chunks
                    .map((c, idx) => ({ ...c, idx }))
                    .filter((c) => c.paragraph === i);
                  return (
                    <div key={i} className="group flex gap-2">
                      <button
                        type="button"
                        onClick={() => player.playParagraph(i)}
                        className="text-muted-foreground hover:text-primary mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-primary/10"
                        aria-label={t.listenParagraph(i + 1)}
                        title={t.listenFromHere}
                      >
                        <Volume2 className="size-4" aria-hidden />
                      </button>
                      <p data-speak data-speak-voice={reading.voice} className="text-[17px] leading-relaxed">
                        {paraChunks.length > 0
                          ? paraChunks.map((c) => (
                              <span
                                key={c.idx}
                                onClick={() => void player.play(c.idx)}
                                className={cn(
                                  "cursor-pointer rounded px-0.5 transition-colors hover:bg-primary/8",
                                  player.position === c.idx && "bg-primary/14 ring-primary/25 font-medium ring-2",
                                )}
                              >
                                {highlightWord(c.text, selectedWord)}{" "}
                              </span>
                            ))
                          : highlightWord(p, selectedWord)}
                      </p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </Section>

          <Section step={3} title={t.readingQuestions}>
            {readingQs.map(({ i }) => (
              <Question key={i} reading={reading} index={i} onChange={onChange} onError={onError} />
            ))}
          </Section>

          <Section step={4} title={t.keyWords}>
            <KeyWords reading={reading} onChange={onChange} onError={onError} />
          </Section>

          {done && (
            <Card className="ring-primary/40 ring-2">
              <CardContent className="flex flex-col items-start gap-3">
                <p className="text-lg font-bold">
                  {t.finished(reading.score!, reading.questions.length)}{" "}
                  {reading.score! >= reading.questions.length * 0.7 ? "🎉" : reading.score! >= reading.questions.length * 0.4 ? "👍" : "💪"}
                </p>
                <p className="text-muted-foreground text-sm">{t.finishedHint}</p>
                <Button variant="outline" onClick={onNew}>
                  {t.newText}
                </Button>
              </CardContent>
            </Card>
          )}
        </>
      ) : (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-start gap-2">
            <p className="font-semibold">{t.lockedTitle}</p>
            <p className="text-muted-foreground text-sm">{t.lockedHint}</p>
            <Button variant="outline" size="sm" onClick={reveal}>
              {t.showNow}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Player({ player }: { player: ReturnType<typeof usePassagePlayer> }) {
  const t = useT().read;
  const { playing, loading, progress } = player;
  return (
    <div className="bg-card ring-foreground/[0.07] flex flex-wrap items-center gap-3 rounded-2xl p-3 ring-1">
      <Button
        size="lg"
        className="min-w-36 gap-2"
        onClick={() => (playing ? player.pause() : player.play())}
        aria-label={playing ? t.pause : t.play}
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : playing ? (
          <Pause className="size-4 fill-current" aria-hidden />
        ) : (
          <Play className="size-4 fill-current" aria-hidden />
        )}
        <span>{loading ? t.loadingAudio.replace(/^⏳\s*/, "") : playing ? t.pauseBtn : progress.current > 0 ? t.resumeBtn : t.playBtn}</span>
      </Button>
      <Button variant="outline" size="lg" className="gap-1.5" onClick={player.restart} aria-label={t.restartLabel}>
        <RotateCcw className="size-4" aria-hidden />
        <span>{t.restart}</span>
      </Button>
      <span className="text-muted-foreground text-xs">
        {progress.current > 0 ? t.paragraphOf(progress.current, progress.total) : t.paragraphs(progress.total)}
      </span>
      <div className="ml-auto flex gap-1" role="group" aria-label={t.speed}>
        {SPEEDS.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => player.setRate(s.value)}
            aria-pressed={player.rate === s.value}
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors",
              player.rate === s.value
                ? "bg-primary text-primary-foreground ring-primary"
                : "text-muted-foreground ring-foreground/10 hover:text-foreground",
            )}
          >
            {t.speeds[s.label]}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({
  step,
  title,
  hint,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">
          <span className="text-primary mr-1.5">{step}.</span>
          {title}
        </h2>
        {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Question({
  reading,
  index,
  onChange,
  onError,
}: {
  reading: ReadingDTO;
  index: number;
  onChange: (r: ReadingDTO) => void;
  onError: (msg: string | null) => void;
}) {
  const q = reading.questions[index];
  const result = reading.answers[index];
  const flagged = reading.flags.includes(index);
  const common = useT().common;
  const [busy, setBusy] = useState(false);

  async function submit(answer: string) {
    if (busy || result) return;
    setBusy(true);
    onError(null);
    try {
      onChange(
        await api<ReadingDTO>(`/api/read/${reading.id}/answer`, { method: "POST", body: JSON.stringify({ index, answer }) }),
      );
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleFlag() {
    onError(null);
    try {
      onChange(
        await api<ReadingDTO>(`/api/read/${reading.id}/flag`, {
          method: "POST",
          body: JSON.stringify({ index, flagged: !flagged }),
        }),
      );
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <Card
      className={cn(
        result && (result.correct ? "border-green-400 dark:border-green-700" : "border-red-400 dark:border-red-700"),
      )}
    >
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <p data-speak className="text-[17px] font-medium">
            {q.question}
          </p>
          {result && <span className="text-base">{result.correct ? "✅" : "❌"}</span>}
        </div>
        <div className={cn("grid gap-2", q.options.length === 2 ? "grid-cols-2" : "sm:grid-cols-3")}>
          {q.options.map((o) => {
            const picked = result?.given === o;
            const right = result && o === result.answer;
            return (
              <button
                key={o}
                type="button"
                disabled={busy || Boolean(result)}
                onClick={() => submit(o)}
                className={cn(
                  "rounded-lg border-2 px-3 py-2 text-left transition-colors",
                  !result && "hover:bg-muted",
                  right && "border-green-400 bg-green-50 dark:bg-green-950",
                  picked && !result?.correct && "border-red-400 bg-red-50 dark:bg-red-950",
                )}
              >
                <span data-speak>{o}</span>
              </button>
            );
          })}
        </div>
        {result && (
          <div className="bg-muted/50 flex flex-col gap-1 rounded-md px-3 py-2 text-sm">
            <p>{result.explanationTr}</p>
            <button
              type="button"
              onClick={toggleFlag}
              className="text-muted-foreground hover:text-foreground self-end text-xs underline"
            >
              {flagged ? common.flagged : common.flagQuestion}
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function KeyWords({
  reading,
  onChange,
  onError,
}: {
  reading: ReadingDTO;
  onChange: (r: ReadingDTO) => void;
  onError: (msg: string | null) => void;
}) {
  const common = useT().common;
  const [adding, setAdding] = useState<number | null>(null);

  async function add(index: number) {
    setAdding(index);
    onError(null);
    try {
      const res = await api<{ reading: ReadingDTO }>(`/api/read/${reading.id}/word`, {
        method: "POST",
        body: JSON.stringify({ index }),
      });
      onChange(res.reading);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setAdding(null);
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col divide-y">
        {reading.keyWords.map((k, i) => (
          <div key={i} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p data-speak className="font-semibold">
                {k.word}
              </p>
              <p className="text-muted-foreground text-sm">{k.meaningTr}</p>
            </div>
            {k.added ? (
              <span className="text-success shrink-0 text-sm font-medium">{common.inCards}</span>
            ) : (
              <Button variant="outline" size="sm" onClick={() => add(i)} disabled={adding !== null}>
                {adding === i ? common.adding : common.addToCards}
              </Button>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
