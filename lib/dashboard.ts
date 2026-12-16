import "server-only";
import { BLOCKS, TEST_BLOCK, type BlockDef } from "@/lib/blocks";
import { getQueue } from "@/lib/cards";
import { dayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { getProfile, getProfileId } from "@/lib/profile";
import { getLessonState } from "@/lib/lesson";
import { getReadingState } from "@/lib/reading";
import { getLocale } from "@/lib/i18n/server";
import { INTL_LOCALE, messagesFor } from "@/lib/i18n";
import { mistakeLabel } from "@/lib/mistake-types";
import { getStreak } from "@/lib/study";

const NEXT_LEVEL: Record<string, string> = { A1: "A2", A2: "B1", B1: "B2", B2: "C1", C1: "C2" };

export type BlockStatus = "done" | "in_progress" | "todo" | "soon";

export type TodayBlock = BlockDef & {
  status: BlockStatus;
  minutesDone: number;
  detail: string;
};

/** Bugün ekranı (PLAN.md "Ekranlar" → Bugün). */
export async function getToday(now = new Date()) {
  const date = dayKey(now);
  const profileId = await getProfileId();
  const [profile, sessions, streak, queue, lessonState, readingState] = await Promise.all([
    getProfile(),
    db.studySession.findMany({ where: { profileId, date } }),
    getStreak(now),
    getQueue(now),
    getLessonState(),
    getReadingState(),
  ]);
  const session = (key: string) => sessions.find((s) => s.block === key);
  const locale = await getLocale();
  const m = messagesFor(locale).dashboard;

  const isSunday = now.getDay() === 0;
  const defs = isSunday ? [...BLOCKS, TEST_BLOCK] : BLOCKS;

  const blocks: TodayBlock[] = defs.map((b) => {
    const s = session(b.key);
    const minutesDone = s?.minutes ?? 0;
    if (!b.href) {
      return { ...b, status: "soon", minutesDone, detail: m.nextVersion };
    }
    let detail = "";
    let done = s?.completed ?? false;
    if (b.key === "vocab") {
      const due = queue.counts.learning + queue.counts.review + queue.counts.new;
      detail = queue.totalCards === 0 ? m.noCards : due > 0 ? m.cardsDue(due) : m.noCardsLeft;
      // Hiç kart yoksa ya da hepsi bittiyse bekleyen iş yok
      if (queue.totalCards > 0 && !queue.card && minutesDone > 0) done = true;
    } else if (b.key === "lesson") {
      const l = lessonState.lesson;
      const doneToday = lessonState.completedLessons.find((c) => c.date === date);
      const suggested = lessonState.topics.find((t) => t.type === lessonState.suggestedTopic);
      if (l?.score != null) {
        detail = `${l.topicLabel} · ${l.score}/${l.exercises.length}`;
        done = true;
      } else if (l) {
        detail = `${l.topicLabel} · ${m.exercises(Object.keys(l.answers).length, l.exercises.length)}`;
      } else if (doneToday) {
        detail = `${doneToday.topicLabel} · ${doneToday.score}/${doneToday.total}`;
        done = true;
      } else {
        detail = m.suggestedTopic(suggested?.label ?? mistakeLabel(lessonState.suggestedTopic, locale));
      }
    } else if (b.key === "listening") {
      const r = readingState.reading;
      const doneToday = readingState.completedReadings.find((c) => c.date === date);
      if (r?.score != null) {
        detail = `${r.topicLabel} · ${r.score}/${r.questions.length}`;
        done = true;
      } else if (r) {
        detail = `${r.topicLabel} · ${m.questions(Object.keys(r.answers).length, r.questions.length)}`;
      } else if (doneToday) {
        detail = `${doneToday.topicLabel} · ${doneToday.score}/${doneToday.total}`;
        done = true;
      } else {
        detail = m.readingIntro;
      }
    } else if (b.key === "speaking") {
      detail = minutesDone > 0 ? m.spokeMinutes(minutesDone) : m.pickScenario;
    }
    const status: BlockStatus = done ? "done" : minutesDone > 0 ? "in_progress" : "todo";
    return { ...b, status, minutesDone, detail };
  });

  const active = blocks.filter((b) => b.status !== "soon");
  const plannedMinutes = active.reduce((n, b) => n + b.minutes, 0);
  const doneMinutes = active.reduce((n, b) => n + (b.status === "done" ? b.minutes : Math.min(b.minutesDone, b.minutes)), 0);
  const totalMinutesToday = sessions.reduce((n, s) => n + s.minutes, 0);

  const hasDueCard = Boolean(queue.card);
  const next =
    queue.totalCards === 0
      ? (active.find((b) => b.key === "speaking" && b.status !== "done") ??
        active.find((b) => b.key !== "vocab" && b.status !== "done") ??
        null)
      : !hasDueCard
        ? (active.find((b) => b.key !== "vocab" && b.status !== "done") ?? null)
        : (active.find((b) => b.status !== "done") ?? null);

  return {
    date: now.toISOString(),
    level: profile.cefrLevel,
    levelProgress: profile.levelProgress,
    nextLevel: NEXT_LEVEL[profile.cefrLevel] ?? null,
    placementDone: profile.placementDone,
    streak,
    blocks,
    next,
    plannedMinutes,
    doneMinutes,
    remainingMinutes: Math.max(0, plannedMinutes - doneMinutes),
    totalMinutesToday,
  };
}

/** İlerleme ekranı (PLAN.md "Ekranlar" → İlerleme). */
export async function getProgress(now = new Date()) {
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (6 - i));
    return d;
  });
  const weekKeys = days.map((d) => dayKey(d));
  const locale = await getLocale();
  const intl = INTL_LOCALE[locale];

  const profileId = await getProfileId();
  const [profile, streak, allSessions, cardGroups, lessons, mistakeGroups, mistakeTotal, conversations] =
    await Promise.all([
      getProfile(),
      getStreak(now),
      db.studySession.findMany({ where: { profileId }, select: { date: true, block: true, minutes: true } }),
      db.card.groupBy({ by: ["state"], where: { profileId }, _count: { _all: true } }),
      db.lesson.findMany({ where: { profileId, score: { not: null } }, select: { score: true } }),
      db.mistake.groupBy({
        by: ["type"],
        where: { profileId, flaggedWrong: false },
        _count: { _all: true },
        orderBy: { _count: { type: "desc" } },
        take: 5,
      }),
      db.mistake.count({ where: { profileId, flaggedWrong: false } }),
      db.conversation.findMany({ where: { profileId }, select: { messages: true } }),
    ]);

  const week = weekKeys.map((key, i) => {
    const byBlock: Record<string, number> = {};
    for (const s of allSessions) if (s.date === key) byBlock[s.block] = (byBlock[s.block] ?? 0) + s.minutes;
    return {
      key,
      label: days[i].toLocaleDateString(intl, { weekday: "short" }),
      fullLabel: days[i].toLocaleDateString(intl, { weekday: "long", day: "numeric", month: "long" }),
      byBlock,
      total: Object.values(byBlock).reduce((a, b) => a + b, 0),
    };
  });

  const cardCount = (states: number[]) =>
    cardGroups.filter((g) => states.includes(g.state)).reduce((n, g) => n + g._count._all, 0);

  const placement = profile.placementResult
    ? (JSON.parse(profile.placementResult) as { weakTopics: { type: string; label: string }[]; date: string })
    : null;

  return {
    level: profile.cefrLevel,
    levelProgress: profile.levelProgress,
    nextLevel: NEXT_LEVEL[profile.cefrLevel] ?? null,
    placementDate: placement?.date ?? null,
    streak,
    totalMinutes: allSessions.reduce((n, s) => n + s.minutes, 0),
    weekMinutes: week.reduce((n, d) => n + d.total, 0),
    week,
    cards: { total: cardCount([0, 1, 2, 3]), learned: cardCount([2]), learning: cardCount([1, 3]), new: cardCount([0]) },
    lessons: {
      done: lessons.length,
      avgScore: lessons.length ? lessons.reduce((n, l) => n + (l.score ?? 0), 0) / lessons.length : null,
    },
    conversations: conversations.filter((c) => (JSON.parse(c.messages) as { role: string }[]).some((m) => m.role === "user"))
      .length,
    topMistakes: mistakeGroups.map((g) => ({ type: g.type, label: mistakeLabel(g.type, locale), count: g._count._all })),
    mistakeTotal,
  };
}
