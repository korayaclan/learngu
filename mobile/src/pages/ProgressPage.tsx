import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useT } from "@/components/i18n-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BLOCKS, TEST_BLOCK, blockTitle as blockTitleOf } from "@/lib/blocks";
import { getProgress } from "@/lib/dashboard";
import { INTL_LOCALE, type Messages } from "@/lib/i18n";
import { useMobileRouter } from "../router";

const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
const GOAL = "B2";

type ProgressData = Awaited<ReturnType<typeof getProgress>>;

export function ProgressPage() {
  const { refreshKey } = useMobileRouter();
  const locale = useLocale();
  const m = useT();
  const [p, setP] = useState<ProgressData | null>(null);

  useEffect(() => {
    let cancelled = false;
    getProgress()
      .then((res) => {
        if (!cancelled) setP(res);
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
      <TopMistakes items={p.topMistakes} total={p.mistakeTotal} t={t} />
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
