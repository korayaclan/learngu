"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useT } from "@/components/i18n-provider";
import { usePassagePlayer } from "@/hooks/use-passage-player";
import { useStudyTimer } from "@/hooks/use-study-timer";
import { api } from "@/lib/api-client";
import type { ReadingDTO, ReadingStateDTO } from "@/lib/reading-types";
import { cn } from "@/lib/utils";

const SPEEDS: { value: number; label: "slow" | "normal" | "fast" }[] = [
  { value: 0.8, label: "slow" },
  { value: 0.9, label: "normal" },
  { value: 1.05, label: "fast" },
];

export function ReadClient() {
  const m = useT();
  const [state, setState] = useState<ReadingStateDTO | null>(null);
  const [reading, setReading] = useState<ReadingDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [choosing, setChoosing] = useState(false);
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
      window.scrollTo({ top: 0 });
    } catch (e) {
      const msg = (e as Error).message;
      if (!/iptal|cancel/i.test(msg)) setError(msg);
    } finally {
      setCreating(false);
    }
  }

  const showChooser = state && (!reading || choosing);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">{m.read.title}</h1>
        {reading && !choosing && (
          <div className="flex flex-wrap items-center gap-2">
            <Score reading={reading} />
            <Button variant="outline" size="xs" onClick={() => setChoosing(true)}>
              {m.lesson.changeTopic}
            </Button>
            <Link
              href="/"
              title={m.lesson.exitHint}
              className={buttonVariants({ variant: "ghost", size: "xs" })}
            >
              {m.lesson.exit}
            </Link>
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
          onChange={(r) =>
            setReading((prev) => (prev?.id === r.id ? { ...r, answers: { ...prev.answers, ...r.answers } } : r))
          }
          onError={setError}
          onNew={() => setChoosing(true)}
        />
      )}

      {showChooser && (
        <TopicChooser
          state={state}
          creating={creating}
          onCreate={create}
          onCancel={reading ? () => setChoosing(false) : undefined}
        />
      )}
    </main>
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
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{t.topic}</span>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            disabled={creating}
            className="border-input bg-background h-9 rounded-md border px-2"
          >
            {state.topics.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
                {o.key === state.suggestedTopic ? t.suggested : ""}
              </option>
            ))}
          </select>
        </label>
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
          <div className="bg-muted/60 text-muted-foreground flex items-start gap-2 rounded-lg px-3 py-2 text-xs">
            <Loader2 className="text-primary mt-0.5 size-3.5 shrink-0 animate-spin" aria-hidden />
            <p>{t.preparingHint}</p>
          </div>
        )}
      </CardContent>
    </Card>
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
  const player = usePassagePlayer(reading.paragraphs, reading.voice);
  const listening = reading.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.part === "listening");
  const readingQs = reading.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.part === "reading");
  const done = reading.score !== null;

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
          {!reading.revealed && (
            <p className="text-muted-foreground text-sm">
              {player.finished
                ? t.listened
                : t.listenFirst}
            </p>
          )}
        </CardContent>
      </Card>

      <Section step={1} title={t.listeningQuestions} hint={reading.revealed ? undefined : t.opensAfter}>
        {listening.map(({ i }) => (
          <Question key={i} reading={reading} index={i} onChange={onChange} onError={onError} />
        ))}
      </Section>

      {reading.revealed ? (
        <>
          <Section step={2} title={t.text} hint={t.textHint}>
            <Card>
              <CardContent className="flex flex-col gap-4">
                {reading.paragraphs.map((p, i) => (
                  <div key={i} className="group flex gap-2">
                    <button
                      type="button"
                      onClick={() => player.playParagraph(i)}
                      className="text-muted-foreground hover:text-primary mt-0.5 shrink-0 text-sm"
                      aria-label={t.listenParagraph(i + 1)}
                      title={t.listenFromHere}
                    >
                      🔊
                    </button>
                    <p
                      data-speak
                      data-speak-voice={reading.voice}
                      className={cn(
                        "rounded-md text-[17px] leading-relaxed transition-colors",
                        player.paragraph === i && "bg-primary/10 ring-primary/20 ring-4",
                      )}
                    >
                      {p}
                    </p>
                  </div>
                ))}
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
        className="min-w-36"
        onClick={() => (playing ? player.pause() : player.play())}
        aria-label={playing ? t.pause : t.play}
      >
        {loading ? t.loadingAudio : playing ? t.pauseBtn : progress.current > 0 ? t.resumeBtn : t.playBtn}
      </Button>
      <Button variant="outline" size="lg" onClick={player.restart} aria-label={t.restartLabel}>
        {t.restart}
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
