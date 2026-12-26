import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Plus } from "lucide-react";
import { useLocale, useT } from "@/components/i18n-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";
import { BLOCKS, TEST_BLOCK, blockTitle as blockTitleOf } from "@/lib/blocks";
import { getProgress } from "@/lib/dashboard";
import { INTL_LOCALE, type Messages } from "@/lib/i18n";
import { mistakeLabel } from "@/lib/mistake-types";
import { useMobileRouter } from "../router";

const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
const GOAL = "B2";

type ProgressData = Awaited<ReturnType<typeof getProgress>>;
type MistakeRow = {
  id: number;
  original: string;
  corrected: string;
  type: string;
  explanationTr: string;
  source: string;
  reviewStep?: number;
  reviewDueAt?: string | null;
  isDue?: boolean;
  createdAt: string;
};
type HeatmapDay = { date: string; minutes: number };

export function ProgressPage() {
  const { refreshKey } = useMobileRouter();
  const locale = useLocale();
  const m = useT();
  const [p, setP] = useState<ProgressData | null>(null);
  const [mistakes, setMistakes] = useState<MistakeRow[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapDay[]>([]);

  useEffect(() => {
    let cancelled = false;
    getProgress()
      .then((res) => {
        if (!cancelled) setP(res);
      })
      .catch(() => {});
    api<{ items: MistakeRow[] }>("/api/mistakes")
      .then((res) => {
        if (!cancelled) setMistakes(res.items ?? []);
      })
      .catch(() => {});
    api<{ days: HeatmapDay[] }>("/api/progress/heatmap")
      .then((res) => {
        if (!cancelled) setHeatmap(res.days ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!p) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
        <p className="text-muted-foreground">{m.common.loading}</p>
      </main>
    );
  }

  const t = m.progress;
  const hours = t.hours;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-3xl font-extrabold">{t.title}</h1>
      <LevelCard
        level={p.level}
        progress={p.levelProgress}
        percent={m.common.percent}
        nextLevel={p.nextLevel}
        placementDate={
          p.placementDate
            ? new Date(p.placementDate).toLocaleDateString(INTL_LOCALE[locale], { day: "numeric", month: "long" })
            : null
        }
        t={t}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t.streak} value={t.streakValue(p.streak.current)} sub={t.longest(p.streak.longest)} />
        <Stat label={t.totalStudy} value={hours(p.totalMinutes)} sub={t.thisWeek(hours(p.weekMinutes))} />
        <Stat label={t.learnedWords} value={String(p.cards.learned)} sub={t.ofCards(p.cards.total)} />
        <Stat
          label={t.lessons}
          value={String(p.lessons.done)}
          sub={p.lessons.avgScore !== null ? t.avg(p.lessons.avgScore.toFixed(1)) : t.none}
        />
      </div>

      <WeekChart week={p.week} m={m} />
      <StudyHeatmap days={heatmap} locale={locale} />
      <MistakeReviewCard
        items={mistakes}
        locale={locale}
        onReviewed={(id, reviewStep, reviewDueAt) =>
          setMistakes((prev) =>
            prev.map((row) => (row.id === id ? { ...row, reviewStep, reviewDueAt, isDue: false } : row)),
          )
        }
      />
      <TopMistakes items={p.topMistakes} total={p.mistakeTotal} t={t} />
      <MistakeLog items={mistakes} locale={locale} />
      <p className="text-muted-foreground text-center text-xs">{t.footer(p.conversations, p.cards.learning, p.cards.new)}</p>
    </main>
  );
}

function LevelCard({
  level,
  progress,
  nextLevel,
  placementDate,
  t,
  percent,
}: {
  level: string;
  progress: number;
  nextLevel: string | null;
  placementDate: string | null;
  t: Messages["progress"];
  percent: (n: number) => string;
}) {
  const idx = LEVELS.indexOf(level);
  const goalIdx = LEVELS.indexOf(GOAL);
  const position = Math.max(0, idx) + progress / 100;
  const toGoal = Math.min(100, Math.round((position / goalIdx) * 100));

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-muted-foreground text-sm">{t.yourLevel}</p>
            <p className="text-4xl font-bold">{level}</p>
          </div>
          {nextLevel && (
            <p className="text-right text-sm">
              {level} → {nextLevel}: <strong>{percent(progress)}</strong>
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex gap-1" aria-label={t.toGoal(GOAL, toGoal)}>
            {LEVELS.map((l, i) => {
              const fill = i < idx ? 100 : i === idx ? progress : 0;
              return (
                <div key={l} className="flex flex-1 flex-col gap-1">
                  <div className="bg-muted h-2 overflow-hidden rounded-full">
                    <div className="bg-primary h-full rounded-full" style={{ width: `${fill}%` }} />
                  </div>
                  <span
                    className={
                      l === GOAL
                        ? "text-xs font-semibold"
                        : i === idx
                          ? "text-xs font-medium"
                          : "text-muted-foreground text-xs"
                    }
                  >
                    {l}
                    {l === GOAL && " 🎯"}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-muted-foreground text-xs">
            {idx >= goalIdx ? t.goalReached : t.goalPath(toGoal)} {placementDate ? t.lastTest(placementDate) : ""}{" "}
            <Link href="/placement" className="underline">
              {t.retake}
            </Link>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-0.5">
        <span className="text-muted-foreground text-xs">{label}</span>
        <span className="text-xl font-semibold">{value}</span>
        <span className="text-muted-foreground text-xs">{sub}</span>
      </CardContent>
    </Card>
  );
}

type Day = ProgressData["week"][number];

function WeekChart({ week, m }: { week: Day[]; m: Messages }) {
  const t = m.progress;
  const blockTitle = (key: string) => blockTitleOf(key, m);
  const series = [...BLOCKS, TEST_BLOCK].filter((b) => week.some((d) => (d.byBlock[b.key] ?? 0) > 0));
  const max = Math.max(60, ...week.map((d) => d.total));
  const niceMax = Math.ceil(max / 30) * 30;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t.last7}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {series.length > 0 ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-hidden>
            {series.map((s) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
                {blockTitle(s.key)}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">{t.noStudy}</p>
        )}

        <div className="flex gap-2">
          <div className="text-muted-foreground flex h-40 flex-col justify-between text-right text-[10px] tabular-nums">
            <span>{m.common.minutes(niceMax)}</span>
            <span>0</span>
          </div>
          <div className="flex h-40 flex-1 items-end gap-2 border-b">
            {week.map((d) => (
              <div key={d.key} className="group relative flex h-full flex-1 flex-col justify-end">
                {d.total > 0 && (
                  <span className="text-muted-foreground mb-0.5 text-center text-[10px] tabular-nums">
                    {d.total}
                  </span>
                )}
                <div className="flex flex-col-reverse gap-[2px]">
                  {series
                    .filter((s) => d.byBlock[s.key])
                    .map((s, i, arr) => (
                      <div
                        key={s.key}
                        className={i === arr.length - 1 ? "rounded-t-[4px]" : ""}
                        style={{
                          background: s.color,
                          height: `${Math.max(2, (d.byBlock[s.key] / niceMax) * 160 - 2)}px`,
                        }}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex gap-2 pl-10">
          {week.map((d) => (
            <span key={d.key} className="text-muted-foreground flex-1 text-center text-xs capitalize">
              {d.label}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function TopMistakes({
  items,
  total,
  t,
}: {
  items: { type: string; label: string; count: number }[];
  total: number;
  t: Messages["progress"];
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t.topMistakes}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t.noMistakes}</p>
        ) : (
          <>
            {items.map((m) => (
              <div key={m.type} className="flex items-center gap-3 text-sm">
                <span className="w-40 shrink-0 truncate">{m.label}</span>
                <div className="flex-1">
                  <div
                    className="h-2 rounded-r-[4px]"
                    style={{ width: `${(m.count / max) * 100}%`, background: "var(--block-vocab)" }}
                  />
                </div>
                <span className="text-muted-foreground w-8 text-right tabular-nums">{m.count}</span>
              </div>
            ))}
            <p className="text-muted-foreground text-xs">
              {t.mistakesTotalBefore(total)}
              <Link href="/lesson" className="underline">
                {t.dailyLesson}
              </Link>
              {t.mistakesTotalAfter}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MistakeLog({ items, locale }: { items: MistakeRow[]; locale: string }) {
  const isTr = locale === "tr";
  const [filter, setFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState(false);
  const [addedIds, setAddedIds] = useState<Record<number, boolean>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const types = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of items) counts.set(row.type, (counts.get(row.type) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  const filtered = useMemo(
    () => (filter === "all" ? items : items.filter((r) => r.type === filter)),
    [items, filter],
  );
  const visible = expanded ? filtered : filtered.slice(0, 12);

  async function addMistakeCard(row: MistakeRow) {
    if (addedIds[row.id] || busyId !== null) return;
    setBusyId(row.id);
    try {
      const prefix = row.type === "spelling" ? (isTr ? "Yazım" : "Spelling") : isTr ? "Doğrusu" : "Correction";
      await api("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word: row.corrected,
          back: `${prefix}: ${row.original}`,
          example: "",
          source: "mistake",
        }),
      });
      setAddedIds((prev) => ({ ...prev, [row.id]: true }));
    } catch {
      // Kart zaten mevcutsa veya eklenemediyse sessizce geç
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {isTr ? "Hata Defteri" : "Mistake Log"}
          {items.length > 0 && (
            <span className="text-muted-foreground ml-2 text-xs font-normal">({items.length})</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {isTr
              ? "Konuşma koçu ve alıştırmalardaki hataların burada birikir."
              : "Mistakes from coach chats and exercises will appear here."}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={
                  filter === "all"
                    ? "bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-[11px] font-semibold"
                    : "bg-muted text-muted-foreground hover:text-foreground rounded-full px-2.5 py-1 text-[11px] font-medium"
                }
              >
                {isTr ? `Tümü (${items.length})` : `All (${items.length})`}
              </button>
              {types.map(([type, count]) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilter(type)}
                  className={
                    filter === type
                      ? "bg-primary text-primary-foreground rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      : "bg-muted text-muted-foreground hover:text-foreground rounded-full px-2.5 py-1 text-[11px] font-medium"
                  }
                >
                  {mistakeLabel(type, isTr ? "tr" : "en")} ({count})
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              {visible.map((row) => {
                const isAdded = Boolean(addedIds[row.id]);
                const dateLabel = new Date(row.createdAt).toLocaleDateString(
                  INTL_LOCALE[locale as keyof typeof INTL_LOCALE] ?? "tr-TR",
                  { day: "numeric", month: "short" },
                );
                return (
                  <div
                    key={row.id}
                    className="bg-muted/40 ring-foreground/8 flex flex-col gap-1.5 rounded-xl p-3 text-xs ring-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="leading-snug">
                          <span className="text-red-600 line-through dark:text-red-400">{row.original}</span>
                          <span className="text-muted-foreground mx-1.5">→</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {row.corrected}
                          </span>
                        </p>
                        {row.explanationTr && (
                          <p className="text-muted-foreground leading-relaxed">{row.explanationTr}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isAdded || busyId === row.id}
                        onClick={() => void addMistakeCard(row)}
                        className={
                          isAdded
                            ? "inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                            : "bg-card ring-foreground/15 hover:bg-accent inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ring-1 transition-colors disabled:opacity-50"
                        }
                      >
                        {isAdded ? <Check className="size-3" /> : <Plus className="size-3" />}
                        <span>{isAdded ? (isTr ? "Eklendi" : "Added") : isTr ? "Kart" : "Card"}</span>
                      </button>
                    </div>
                    <div className="text-muted-foreground flex items-center gap-2 text-[10px]">
                      <span className="bg-background/80 rounded-full px-2 py-0.5 font-medium">
                        {mistakeLabel(row.type, isTr ? "tr" : "en")}
                      </span>
                      <span>{dateLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {filtered.length > 12 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="text-primary self-center text-xs font-semibold hover:underline"
              >
                {expanded
                  ? isTr
                    ? "Daha az göster"
                    : "Show less"
                  : isTr
                    ? `Tümünü göster (${filtered.length})`
                    : `Show all (${filtered.length})`}
              </button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function StudyHeatmap({ days, locale }: { days: HeatmapDay[]; locale: string }) {
  const isTr = locale === "tr";
  if (days.length === 0) return null;
  const activeCount = days.filter((d) => d.minutes > 0).length;
  const colorFor = (min: number) => {
    if (min <= 0) return "bg-muted";
    if (min < 10) return "bg-primary/25";
    if (min < 25) return "bg-primary/50";
    if (min < 45) return "bg-primary/75";
    return "bg-primary";
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base">
          <span>{isTr ? "Son 12 Hafta" : "Last 12 Weeks"}</span>
          <span className="text-muted-foreground text-xs font-normal tabular-nums">
            {isTr ? `${activeCount} aktif gün` : `${activeCount} active days`}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1">
          {days.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${d.minutes} dk`}
              className={`size-3 rounded-[3px] transition-colors sm:size-3.5 ${colorFor(d.minutes)}`}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

const REVIEW_STEPS = [1, 3, 7, 16, 35];

function MistakeReviewCard({
  items,
  locale,
  onReviewed,
}: {
  items: MistakeRow[];
  locale: string;
  onReviewed: (id: number, reviewStep: number, reviewDueAt: string) => void;
}) {
  const isTr = locale === "tr";
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const due = useMemo(() => items.filter((m) => m.isDue), [items]);
  const current = due[0];

  if (!current) return null;

  const step = Math.min(current.reviewStep ?? 0, REVIEW_STEPS.length - 1);
  const nextDays = REVIEW_STEPS[Math.min(step + 1, REVIEW_STEPS.length - 1)];

  async function answer(remembered: boolean) {
    if (!current || busy) return;
    setBusy(true);
    try {
      const res = await api<{ id: number; reviewStep: number; reviewDueAt: string }>(
        `/api/mistakes/${current.id}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ remembered }),
        },
      );
      setRevealed(false);
      onReviewed(res.id, res.reviewStep, res.reviewDueAt);
    } catch {
      // sessiz geç
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="ring-primary/25 ring-1">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-base">
          <span>{isTr ? "Hata Tekrarı" : "Mistake Review"}</span>
          <span className="bg-primary/10 text-primary rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums">
            {isTr ? `${due.length} bekliyor · Aşama ${step + 1}/5` : `${due.length} due · Step ${step + 1}/5`}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-muted-foreground text-xs">
          {isTr ? "Bu ifadedeki hatayı düzelt:" : "Spot and fix the mistake in this phrase:"}
        </p>
        <p className="bg-muted/50 rounded-xl px-3.5 py-2.5 text-sm font-medium text-red-700 dark:text-red-300">
          {current.original}
        </p>
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-xs font-bold transition-opacity hover:opacity-90"
          >
            {isTr ? "Doğrusunu Göster" : "Show Correction"}
          </button>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="rounded-xl bg-emerald-500/10 px-3.5 py-2.5 text-sm">
              <p className="font-bold text-emerald-800 dark:text-emerald-300">{current.corrected}</p>
              {current.explanationTr && (
                <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{current.explanationTr}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void answer(false)}
                className="rounded-full border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                {isTr ? "Hatırlamadım (1 gün)" : "Forgot (1d)"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void answer(true)}
                className="rounded-full border border-emerald-400 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                {step >= REVIEW_STEPS.length - 1
                  ? isTr
                    ? "Pekiştirdim ✓"
                    : "Mastered ✓"
                  : isTr
                    ? `Hatırladım (${nextDays} gün)`
                    : `Got it (${nextDays}d)`}
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
