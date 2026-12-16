"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Loader2, Trash2 } from "lucide-react";
import { TargetKeys, useTargetInput } from "@/components/target-keys";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ThemedSelect } from "@/components/ui/themed-select";
import { useFillLang, useLocale, useT } from "@/components/i18n-provider";
import { useSpeechSynthesis } from "@/hooks/use-speech-synthesis";
import { useStudyTimer } from "@/hooks/use-study-timer";
import { api } from "@/lib/api-client";
import { INTL_LOCALE } from "@/lib/i18n";
import type { AnswerResult, CompletedLessonDTO, ExerciseDTO, LessonDTO, LessonStateDTO } from "@/lib/lesson-types";
import { cn } from "@/lib/utils";

type Tts = ReturnType<typeof useSpeechSynthesis>;

function toCompletedSummary(l: LessonDTO): CompletedLessonDTO {
  return {
    id: l.id,
    date: l.date,
    topic: l.topic,
    topicLabel: l.topicLabel,
    titleTr: l.titleTr,
    score: l.score ?? 0,
    total: l.exercises.length,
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

export function LessonClient() {
  const m = useT();
  const [state, setState] = useState<LessonStateDTO | null>(null);
  const [lesson, setLesson] = useState<LessonDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadingLessonId, setLoadingLessonId] = useState<number | null>(null);
  // Ders seçiciyi gösterme (aktif dersten konu değiştirirken) ve tamamlanan dersi inceleme durumu
  const [choosing, setChoosing] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const tts = useSpeechSynthesis("af_heart");
  useStudyTimer("lesson");

  useEffect(() => {
    api<LessonStateDTO>("/api/lesson")
      .then((s) => {
        setState(s);
        setLesson(s.lesson);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  async function create(topic: string) {
    setCreating(true);
    setError(null);
    try {
      const l = await api<LessonDTO>("/api/lesson", {
        method: "POST",
        body: JSON.stringify({ topic }),
      });
      setLesson(l);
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
    setLoadingLessonId(id);
    setError(null);
    try {
      const l = await api<LessonDTO>(`/api/lesson/${id}`);
      setLesson(l);
      setReviewing(true);
      setChoosing(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingLessonId(null);
    }
  }

  async function deleteCompleted(id: number) {
    setError(null);
    const prevList = state?.completedLessons ?? [];
    setState((prev) =>
      prev ? { ...prev, completedLessons: prev.completedLessons.filter((c) => c.id !== id) } : prev,
    );
    try {
      await api(`/api/lesson/${id}`, { method: "DELETE" });
    } catch (e) {
      setState((prev) => (prev ? { ...prev, completedLessons: prevList } : prev));
      setError((e as Error).message);
    }
  }

  function handleLessonChange(updated: LessonDTO) {
    setLesson((prev) =>
      prev?.id === updated.id ? { ...updated, answers: { ...prev.answers, ...updated.answers } } : updated,
    );
    if (updated.score !== null) {
      setState((prev) => {
        if (!prev) return prev;
        const summary = toCompletedSummary(updated);
        const rest = (prev.completedLessons ?? []).filter((c) => c.id !== updated.id);
        return { ...prev, completedLessons: [summary, ...rest] };
      });
    }
  }

  async function cancelActiveLesson() {
    if (!lesson || !window.confirm(m.lesson.confirmCancel)) return;
    setError(null);
    const id = lesson.id;
    try {
      await api(`/api/lesson/${id}`, { method: "DELETE" });
      setLesson(null);
      setChoosing(false);
      setReviewing(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function backToLessonHome() {
    setLesson(null);
    setReviewing(false);
    setChoosing(false);
    window.scrollTo({ top: 0 });
  }

  const isCompletedView = Boolean(lesson && (reviewing || lesson.score !== null));
  const showChooser = state && (!lesson || choosing);
  const completedLessons = state?.completedLessons ?? [];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-extrabold">{m.lesson.title}</h1>
        {lesson && !choosing && (
          <div className="flex flex-wrap items-center gap-2">
            <Progress lesson={lesson} />
            {isCompletedView ? (
              <Button variant="outline" size="xs" onClick={backToLessonHome}>
                {m.lesson.backToLessons}
              </Button>
            ) : (
              <>
                <Button variant="outline" size="xs" onClick={() => setChoosing(true)}>
                  {m.lesson.changeTopic}
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={cancelActiveLesson}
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

      {lesson && !choosing && (
        <LessonView
          key={lesson.id}
          lesson={lesson}
          tts={tts}
          // Aynı anda gönderilen cevapların yanıtları birbirini silmesin
          onChange={handleLessonChange}
          onError={setError}
          onAnother={backToLessonHome}
        />
      )}

      {showChooser && (
        <>
          <TopicChooser
            state={state}
            creating={creating}
            onCreate={create}
            onCancel={lesson && lesson.score === null ? () => setChoosing(false) : undefined}
          />
          {completedLessons.length > 0 && (
            <CompletedLessonsList
              lessons={completedLessons}
              loadingId={loadingLessonId}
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

function Progress({ lesson }: { lesson: LessonDTO }) {
  const answered = Object.keys(lesson.answers).length;
  const correct = Object.values(lesson.answers).filter((a) => a.correct).length;
  return (
    <span className="text-muted-foreground text-sm">
      {answered}/{lesson.exercises.length} · ✓ {correct}
    </span>
  );
}

function TopicChooser({
  state,
  creating,
  onCreate,
  onCancel,
}: {
  state: LessonStateDTO;
  creating: boolean;
  onCreate: (topic: string) => void;
  onCancel?: () => void;
}) {
  const t = useT().lesson;
  const common = useT().common;
  const [topic, setTopic] = useState(state.suggestedTopic);
  const selected = state.topics.find((t) => t.type === topic);
  const isSuggested = topic === state.suggestedTopic;
  const reason = isSuggested
    ? selected && selected.score > 0
      ? t.reasonWeak
      : t.reasonCurriculum
    : selected && selected.score > 0
      ? t.ownChoiceScore(selected.score)
      : t.ownChoice;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{onCancel ? t.another : t.todays}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div>
          <p className="text-lg font-medium">{selected?.label ?? topic}</p>
          <p className="text-muted-foreground text-sm">{reason}</p>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{t.topic}</span>
          <ThemedSelect
            title={t.topic}
            value={topic}
            onChange={setTopic}
            disabled={creating}
            options={state.topics.map((o) => {
              const badgeParts = [
                o.score > 0 ? t.weaknessScore(o.score).replace(/^\s*\(|\)\s*$/g, "") : "",
                o.type === state.suggestedTopic ? t.suggested.replace(/^\s*—\s*/, "") : "",
              ].filter(Boolean);
              return {
                value: o.type,
                label: o.label,
                badge: badgeParts.length ? badgeParts.join(" · ") : undefined,
              };
            })}
          />
        </div>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => onCreate(topic)} disabled={creating}>
            {creating && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {creating ? t.preparing : t.prepare}
          </Button>
          {onCancel && (
            <Button variant="outline" onClick={onCancel} disabled={creating}>
              {common.cancel}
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

const SWIPE_DELETE_THRESHOLD = 115;

function CompletedLessonsList({
  lessons,
  loadingId,
  disabled,
  onSelect,
  onDelete,
}: {
  lessons: CompletedLessonDTO[];
  loadingId: number | null;
  disabled: boolean;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
}) {
  const t = useT().lesson;
  const locale = useLocale();
  const todayKey = localDayKey(0);
  const yesterdayKey = localDayKey(-1);

  function formatDate(dateKey: string) {
    if (dateKey === todayKey) return t.today;
    if (dateKey === yesterdayKey) return t.yesterday;
    const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return dateKey;
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return d.toLocaleDateString(INTL_LOCALE[locale], { day: "numeric", month: "short" });
  }

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">{t.completedLessons}</h2>
          <span className="text-muted-foreground text-xs">{lessons.length}</span>
        </div>
        <span className="text-muted-foreground text-[11px]">{t.swipeToDeleteHint}</span>
      </div>
      <div className="flex flex-col gap-2">
        {lessons.map((item) => (
          <SwipeableCompletedRow
            key={item.id}
            item={item}
            dateLabel={formatDate(item.date)}
            isLoading={loadingId === item.id}
            disabled={disabled || loadingId !== null}
            onSelect={() => onSelect(item.id)}
            onDelete={() => onDelete(item.id)}
          />
        ))}
      </div>
    </section>
  );
}

function SwipeableCompletedRow({
  item,
  dateLabel,
  isLoading,
  disabled,
  onSelect,
  onDelete,
}: {
  item: CompletedLessonDTO;
  dateLabel: string;
  isLoading: boolean;
  disabled: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const t = useT().lesson;
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    locked: "x" | "y" | null;
    dragX: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const absX = Math.abs(dragX);
  const progress = Math.min(1, absX / SWIPE_DELETE_THRESHOLD);
  const readyToDelete = absX >= SWIPE_DELETE_THRESHOLD;

  const pct = item.total > 0 ? item.score / item.total : 0;
  const scoreTone =
    pct >= 0.7
      ? "bg-green-500/15 text-green-700 dark:text-green-300"
      : pct >= 0.5
        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
        : "bg-muted text-muted-foreground";
  const sameLabel = item.titleTr.trim().toLowerCase() === item.topicLabel.trim().toLowerCase();
  const subtitle = sameLabel ? dateLabel : `${item.topicLabel} · ${dateLabel}`;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || deleting || (e.pointerType === "mouse" && e.button !== 0)) return;
    suppressClickRef.current = false;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      pointerId: e.pointerId,
      locked: null,
      dragX: 0,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || deleting) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        d.locked = "x";
        suppressClickRef.current = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      } else {
        d.locked = "y";
        return;
      }
    }
    if (d.locked === "x") {
      const raw = Math.min(0, dx);
      // Eşik geçildikten sonra kontrollü lastik direnci uygula
      const next =
        raw < -SWIPE_DELETE_THRESHOLD
          ? -SWIPE_DELETE_THRESHOLD + (raw + SWIPE_DELETE_THRESHOLD) * 0.35
          : raw;
      d.dragX = next;
      setDragX(next);
    }
  }

  function finishSwipe(e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setDragging(false);

    if (!cancelled && d.locked === "x" && Math.abs(d.dragX) >= SWIPE_DELETE_THRESHOLD) {
      setDeleting(true);
      setDragX(-480);
      window.setTimeout(() => {
        onDelete();
      }, 220);
    } else {
      setDragX(0);
    }
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl ring-1 transition-[max-height,opacity,margin] duration-200",
        readyToDelete || deleting ? "ring-destructive/60" : "ring-foreground/10",
        deleting ? "max-h-0 opacity-0" : "max-h-28 opacity-100",
      )}
    >
      {/* Arka katman: sola kaydırdıkça kademeli açılan silme alanı */}
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 flex items-center justify-end px-5 transition-colors duration-150",
          readyToDelete || deleting
            ? "bg-destructive text-white"
            : "bg-destructive/15 text-destructive",
        )}
      >
        <div
          className="flex items-center gap-2 text-xs font-semibold transition-transform duration-150"
          style={{
            opacity: deleting ? 1 : Math.max(0.2, progress),
            transform: `scale(${readyToDelete ? 1.08 : 0.8 + progress * 0.22})`,
          }}
        >
          <span>{readyToDelete ? t.swipeDeleteRelease : t.swipeDeletePull}</span>
          <Trash2 className="size-4 shrink-0" />
        </div>
      </div>

      {/* Ön katman: ders satırı */}
      <div
        role="button"
        tabIndex={disabled || deleting ? -1 : 0}
        aria-disabled={disabled || deleting}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishSwipe(e, false)}
        onPointerCancel={(e) => finishSwipe(e, true)}
        onClick={() => {
          if (disabled || deleting || suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          onSelect();
        }}
        onKeyDown={(e) => {
          if (disabled || deleting) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        style={{
          touchAction: "pan-y",
          transform: `translateX(${dragX}px)`,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={cn(
          "bg-card hover:bg-accent/50 relative z-10 flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left select-none",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <CheckCircle2 className="size-5 shrink-0 text-green-500" aria-hidden />
          <div className="min-w-0">
            <p className="truncate font-semibold">{item.titleTr}</p>
            <p className="text-muted-foreground truncate text-xs">{subtitle}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums", scoreTone)}>
            {item.score}/{item.total}
          </span>
          <span className="text-muted-foreground inline-flex items-center gap-0.5 text-xs font-medium">
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <>
                <span className="hidden sm:inline">{t.reviewLesson}</span>
                <ChevronRight className="size-4" aria-hidden />
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

function LessonView({
  lesson,
  tts,
  onChange,
  onError,
  onAnother,
}: {
  lesson: LessonDTO;
  tts: Tts;
  onChange: (l: LessonDTO) => void;
  onError: (msg: string | null) => void;
  onAnother: () => void;
}) {
  const t = useT().lesson;
  // Henüz soru çözülmemişse konu açıklaması açık başlasın; devam edilen veya biten derste kapalı açılsın.
  const [topicOpen, setTopicOpen] = useState(
    () => Object.keys(lesson.answers).length === 0 && lesson.score === null,
  );

  return (
    <>
      <Card className="gap-0 py-0">
        <CardHeader className="p-0">
          <button
            type="button"
            onClick={() => setTopicOpen((o) => !o)}
            aria-expanded={topicOpen}
            className="hover:bg-accent/40 flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors"
          >
            <div className="flex min-w-0 flex-col gap-1.5">
              <Badge variant="secondary" className="w-fit">
                {lesson.topicLabel}
              </Badge>
              <CardTitle className="text-xl">{lesson.titleTr}</CardTitle>
              {!topicOpen && (
                <span className="text-muted-foreground text-xs">
                  {t.examplesCount(lesson.examples.length)} · {t.showTopic}
                </span>
              )}
            </div>
            <span
              className="bg-muted/70 text-muted-foreground inline-flex size-8 shrink-0 items-center justify-center rounded-full"
              aria-hidden
            >
              {topicOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            </span>
          </button>
        </CardHeader>
        {topicOpen && (
          <CardContent className="flex flex-col gap-4 px-5 pt-1 pb-5">
            <Explanation text={lesson.explanationTr} />
            <div className="flex flex-col gap-2">
              <h2 className="font-medium">{t.examples}</h2>
              <ul className="flex flex-col gap-2">
                {lesson.examples.map((ex, i) => (
                  <li key={i} className="bg-muted/50 rounded-md px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <span data-speak>{ex.en}</span>
                      <SpeakIcon text={ex.en} tts={tts} />
                    </div>
                    <div className="text-muted-foreground text-sm">{ex.tr}</div>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setTopicOpen(false)}
              className="text-muted-foreground hover:text-foreground border-border/60 flex items-center justify-center gap-1.5 border-t pt-3 text-xs font-medium transition-colors"
            >
              <ChevronUp className="size-3.5" aria-hidden />
              <span>{t.hideTopic}</span>
            </button>
          </CardContent>
        )}
      </Card>

      <h2 className="mt-2 text-lg font-semibold">{t.exercises}</h2>
      {lesson.exercises.map((ex, i) => (
        <ExerciseCard
          key={`${lesson.id}-${i}`}
          lessonId={lesson.id}
          index={i}
          exercise={ex}
          result={lesson.answers[i]}
          flagged={lesson.flags.includes(i)}
          onChange={onChange}
          onError={onError}
        />
      ))}

      {lesson.score !== null && <ResultCard lesson={lesson} onAnother={onAnother} />}
    </>
  );
}

/** Kısa paragraflar ve "- " ile başlayan satırlar için basit gösterim. */
function Explanation({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const isItem = /^[-•*]\s+/.test(line);
    const last = blocks.at(-1);
    const content = line.replace(/^[-•*]\s+/, "");
    if (last && last.list === isItem && isItem) last.lines.push(content);
    else blocks.push({ list: isItem, lines: [content] });
  }
  return (
    <div className="flex flex-col gap-2 leading-relaxed">
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i} className="list-disc pl-5">
            {b.lines.map((l, j) => (
              <li key={j}>{l}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b.lines[0]}</p>
        ),
      )}
    </div>
  );
}

/** "___" kısmını vurgulayarak göster. */
function Prompt({ text }: { text: string }) {
  const parts = text.split(/(_{2,})/);
  return (
    <p data-speak className="text-lg">
      {parts.map((p, i) =>
        /^_{2,}$/.test(p) ? (
          <span key={i} className="text-primary mx-1 inline-block min-w-12 border-b-2 border-current text-center">
            &nbsp;
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}

function ExerciseCard({
  lessonId,
  index,
  exercise,
  result,
  flagged,
  onChange,
  onError,
}: {
  lessonId: number;
  index: number;
  exercise: ExerciseDTO;
  result?: AnswerResult;
  flagged: boolean;
  onChange: (l: LessonDTO) => void;
  onError: (msg: string | null) => void;
}) {
  const m = useT();
  const t = m.lesson;
  const L = useFillLang();
  const [value, setValue] = useState("");
  const valueRef = useRef<HTMLInputElement>(null);
  const keys = useTargetInput();
  const [busy, setBusy] = useState(false);
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);

  // Boşluk cümlenin başındaysa büyük harfle başlayabilir; ortasındaysa küçük harfle yazılsın.
  const blankMatch = exercise.kind === "fill_blank" ? exercise.prompt.match(/_{2,}/) : null;
  const beforeBlank = blankMatch ? exercise.prompt.slice(0, blankMatch.index).trim() : "";
  const startsSentence =
    exercise.kind === "translate" || beforeBlank === "" || /[.!?]$/.test(beforeBlank);

  function handleTextChange(raw: string) {
    let next = keys.transform(raw);
    if (
      exercise.kind === "fill_blank" &&
      !startsSentence &&
      value === "" &&
      next.length === 1 &&
      next !== next.toLowerCase()
    ) {
      // Android/Samsung klavyeleri autoCapitalize="none" olsa da ilk harfi zorla büyütebiliyor
      next = next.toLowerCase();
    }
    setValue(next);
  }

  async function submit(answer: string) {
    if (busy || result) return;
    setBusy(true);
    setPendingAnswer(answer);
    onError(null);
    try {
      onChange(
        await api<LessonDTO>(`/api/lesson/${lessonId}/answer`, {
          method: "POST",
          body: JSON.stringify({ index, answer }),
        }),
      );
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
      setPendingAnswer(null);
    }
  }

  /** "Bu soru hatalı": dersi üreten modele kötü örnek etiketi; bu sorudaki hata zayıf konuya sayılmaz. */
  async function toggleFlag() {
    onError(null);
    try {
      onChange(
        await api<LessonDTO>(`/api/lesson/${lessonId}/flag`, {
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
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>
            {index + 1}. {L(t.kinds[exercise.kind])}
          </span>
          {result ? (
            <span className="text-base">{result.correct ? "✅" : "❌"}</span>
          ) : busy ? (
            <span className="text-primary font-medium">{t.checking}</span>
          ) : null}
        </div>

        <Prompt text={exercise.prompt} />

        {exercise.kind === "multiple_choice" ? (
          <div className="grid gap-2 sm:grid-cols-3">
            {exercise.options.map((o) => {
              const picked = result?.given === o;
              const right = result && o === result.answer;
              const checkingThis = busy && pendingAnswer === o;
              return (
                <button
                  key={o}
                  type="button"
                  disabled={busy || Boolean(result)}
                  onClick={() => submit(o)}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border-2 px-3 py-2 text-left transition-colors",
                    !result && !checkingThis && "hover:bg-muted",
                    checkingThis && "border-primary bg-primary/10",
                    right && "border-green-400 bg-green-50 dark:bg-green-950",
                    picked && !result?.correct && "border-red-400 bg-red-50 dark:bg-red-950",
                  )}
                >
                  <span>{o}</span>
                  {checkingThis && <Loader2 className="text-primary size-3.5 shrink-0 animate-spin" aria-hidden />}
                </button>
              );
            })}
          </div>
        ) : result ? (
          <p>
            <span className="text-muted-foreground text-sm">{m.common.yourAnswer}</span>
            {result.given || "—"}
          </p>
        ) : (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim()) submit(value);
            }}
          >
            <div className="flex gap-2">
              <Input
                ref={valueRef}
                value={value}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder={exercise.kind === "translate" ? L(t.typeSentence) : t.typeGap}
                disabled={busy}
                autoComplete="off"
                autoCorrect={exercise.kind === "fill_blank" ? "off" : undefined}
                autoCapitalize={startsSentence ? "sentences" : "none"}
                spellCheck={false}
              />
              <Button type="submit" disabled={busy || !value.trim()}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : t.check}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <TargetKeys inputRef={valueRef} input={keys} compact />
              <button
                type="button"
                disabled={busy}
                onClick={() => submit("")}
                className="text-muted-foreground hover:text-foreground ml-auto text-xs underline underline-offset-2 disabled:opacity-50"
              >
                {t.dontKnowSkip}
              </button>
            </div>
          </form>
        )}

        {result && (
          <div className="bg-muted/50 flex flex-col gap-1 rounded-md px-3 py-2 text-sm">
            {!result.correct && (
              <p>
                <span className="text-muted-foreground">{t.correctAnswer}</span>
                <span data-speak className="font-medium">
                  {result.answer}
                </span>
              </p>
            )}
            {result.corrected && (
              <p>
                <span className="text-muted-foreground">{t.corrected}</span>
                <span data-speak className="font-medium">
                  {result.corrected}
                </span>
              </p>
            )}
            {result.feedbackTr && <p>{result.feedbackTr}</p>}
            <p className={cn(result.feedbackTr && "text-muted-foreground")}>{result.explanationTr}</p>
            <button
              type="button"
              onClick={toggleFlag}
              className="text-muted-foreground hover:text-foreground self-end text-xs underline"
            >
              {flagged ? m.common.flagged : m.common.flagQuestion}
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ResultCard({ lesson, onAnother }: { lesson: LessonDTO; onAnother: () => void }) {
  const t = useT().lesson;
  const total = lesson.exercises.length;
  const score = lesson.score ?? 0;
  const wrong = total - score;
  const message = score >= 9 ? t.great : score >= 7 ? t.good : t.more;
  return (
    <Card className="border-primary/40">
      <CardContent className="flex flex-col gap-3 text-center">
        <p className="text-3xl font-semibold">
          {score}/{total}
        </p>
        <p>{message}</p>
        {wrong > 0 && <p className="text-muted-foreground text-sm">{t.wrongAdded(wrong)}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/speak" className={buttonVariants()}>
            {t.toConversation}
          </Link>
          <Link href="/cards" className={buttonVariants({ variant: "outline" })}>
            {t.toCards}
          </Link>
          <Button variant="outline" onClick={onAnother}>
            {t.another}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function SpeakIcon({ text, tts }: { text: string; tts: Tts }) {
  const t = useT().cards;
  const active = tts.speakingText === text;
  const loading = tts.loadingText === text;
  return (
    <button
      type="button"
      onClick={() => (active ? tts.stop() : tts.speak(text))}
      className="text-muted-foreground hover:text-foreground shrink-0"
      aria-label={active ? t.stopReading : t.readAloud}
    >
      {loading ? <span className="inline-block animate-pulse">⏳</span> : active ? "⏹" : "🔊"}
    </button>
  );
}
