import "server-only";
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card as FsrsCard, type Grade } from "ts-fsrs";
import { callAI } from "@/lib/ai";
import type { Card } from "@/lib/generated/prisma/client";
import { db } from "@/lib/db";
import { getProfile, getProfileId } from "@/lib/profile";
import type { CardDTO, CardListItem, QueueDTO } from "@/lib/card-types";
import { buildCardPrompt, buildEnrichPrompt, CardSchema, EnrichSchema } from "@/lib/prompts/card";
import { targetPack } from "@/lib/prompts/target";
import { looksTurkish } from "@/lib/prompts/lang";
import { markBlockCompleted } from "@/lib/study";
import { getLanguage, type Language } from "@/lib/languages";
import type { Messages } from "@/lib/i18n";
import { getNativeLanguageForAI, getT } from "@/lib/i18n/server";
import { isSingleEmoji, isSpellingSlip } from "@/lib/typing";

/** Günde en fazla bu kadar yeni kart (PLAN.md "Öğrenme motoru" 4). */
export const DAILY_NEW_LIMIT = 30;
/** Başka kart kalmayınca, birkaç dakika sonra sırası gelecek öğrenme kartlarını öne al. */
const LEARN_AHEAD_MS = 20 * 60 * 1000;

const schedulerCache = new Map<number, ReturnType<typeof fsrs>>();
function getScheduler(raw?: number | null) {
  const r = raw === 0.85 || raw === 0.93 ? raw : 0.9;
  let s = schedulerCache.get(r);
  if (!s) {
    s = fsrs(generatorParameters({ enable_fuzz: true, request_retention: r }));
    schedulerCache.set(r, s);
  }
  return s;
}

const State = { New: 0, Learning: 1, Review: 2, Relearning: 3 } as const;

function startOfToday(now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d;
}

function toFsrs(c: Card): FsrsCard {
  return {
    due: c.due,
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as FsrsCard["state"],
    last_review: c.lastReview ?? undefined,
  };
}

function formatInterval(from: Date, to: Date, u: Messages["interval"]) {
  const min = Math.max(1, Math.round((to.getTime() - from.getTime()) / 60000));
  if (min < 60) return `${min} ${u.min}`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours} ${u.h}`;
  const days = Math.round(hours / 24);
  if (days < 31) return `${days} ${u.day}`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} ${u.month}`;
  return `${(days / 365).toFixed(1)} ${u.year}`;
}

function toDTO(c: Card, now: Date, u: Messages["interval"], retention?: number | null): CardDTO {
  const preview = getScheduler(retention).repeat(toFsrs(c), now);
  const grades = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[];
  const intervals = Object.fromEntries(
    grades.map((g) => [g, formatInterval(now, preview[g].card.due, u)]),
  ) as CardDTO["intervals"];
  return {
    id: c.id,
    front: c.front,
    back: c.back,
    example: c.example,
    exampleTr: c.exampleTr || null,
    emoji: c.emoji || null,
    source: c.source,
    state: c.state,
    intervals,
  };
}

/** Sıradaki kart ve sayaçlar. Öncelik: öğrenme → tekrar → yeni → (öne alınan) öğrenme. */
export async function getQueue(now = new Date()): Promise<QueueDTO> {
  const today = startOfToday(now);
  const profile = await getProfile();
  const profileId = profile.id;
  const [learningDue, reviewDue, newToday, newAvailable, totalCards] = await Promise.all([
    db.card.findMany({
      where: { profileId, state: { in: [State.Learning, State.Relearning] }, due: { lte: now } },
      orderBy: { due: "asc" },
    }),
    db.card.findMany({ where: { profileId, state: State.Review, due: { lte: now } }, orderBy: { due: "asc" } }),
    db.card.count({ where: { profileId, firstReviewedAt: { gte: today } } }),
    db.card.count({ where: { profileId, state: State.New } }),
    db.card.count({ where: { profileId } }),
  ]);

  const newBudget = Math.max(0, DAILY_NEW_LIMIT - newToday);
  const newCount = Math.min(newBudget, newAvailable);

  let next: Card | null = learningDue[0] ?? reviewDue[0] ?? null;
  if (!next && newCount > 0) {
    next = await db.card.findFirst({ where: { profileId, state: State.New }, orderBy: { createdAt: "asc" } });
  }
  if (!next) {
    next = await db.card.findFirst({
      where: {
        profileId,
        state: { in: [State.Learning, State.Relearning] },
        due: { lte: new Date(now.getTime() + LEARN_AHEAD_MS) },
      },
      orderBy: { due: "asc" },
    });
  }

  let nextDueAt: string | null = null;
  if (!next) {
    const upcoming = await db.card.findFirst({
      where: { profileId, state: { not: State.New } },
      orderBy: { due: "asc" },
      select: { due: true },
    });
    nextDueAt = upcoming?.due.toISOString() ?? null;
  }

  return {
    card: next ? toDTO(next, now, (await getT()).interval, profile.requestRetention) : null,
    counts: { learning: learningDue.length, review: reviewDue.length, new: newCount },
    newToday,
    newLimit: DAILY_NEW_LIMIT,
    nextDueAt,
    totalCards,
  };
}

/** "Yazarak çalış" modunda kullanıcının ilk denemede yazdığı biçim (yazım hatası kaydı için). */
export type TypingReview = { typed: string };

/** Kartı puanla (1 Tekrar, 2 Zor, 3 İyi, 4 Kolay) ve bir sonraki tekrarı planla. */
export async function reviewCard(id: number, rating: 1 | 2 | 3 | 4, now = new Date(), typing?: TypingReview) {
  const profile = await getProfile();
  const profileId = profile.id;
  const card = await db.card.findUniqueOrThrow({ where: { id, profileId } });
  // Yazarak modda ilk deneme 1–2 harf yanlışsa ("recieve") yazım hatası olarak kaydedilir.
  // Tamamen farklı bir kelime yazım hatası değil, bilmemektir: puanda zaten "Tekrar" olarak var.
  const typed = typing?.typed.trim().slice(0, 80);
  if (typed && isSpellingSlip(card.front, typed)) {
    const t = await getT();
    await db.mistake.create({
      data: {
        profileId,
        original: typed,
        corrected: card.front,
        type: "spelling",
        explanationTr: t.cards.typing.spellingNote(card.front),
        source: "cards",
      },
    });
  }
  const { card: next } = getScheduler(profile.requestRetention).next(toFsrs(card), now, rating as Grade);
  await db.card.update({
    where: { id, profileId },
    data: {
      due: next.due,
      stability: next.stability,
      difficulty: next.difficulty,
      scheduledDays: next.scheduled_days,
      learningSteps: next.learning_steps,
      reps: next.reps,
      lapses: next.lapses,
      state: next.state,
      lastReview: now,
      firstReviewedAt: card.firstReviewedAt ?? now,
    },
  });
  const queue = await getQueue(now);
  // Bugünlük kart kalmadıysa kelime bloğu tamamlandı
  if (!queue.card) await markBlockCompleted("vocab", now);
  return queue;
}

/**
 * Kelime ekle. Anlam (back) verilmezse yapay zekâ ana dildeki anlamı, örnek cümleyi ve çevirisini,
 * emojiyi doldurur; verilirse (ör. okuma metnindeki anahtar kelime) model çağrılmaz, eksikler
 * sonra enrichCards ile tamamlanır.
 */
export async function addCard(word: string, opts: { source?: string; back?: string; example?: string } = {}) {
  let front = word.trim();
  let back = opts.back?.trim() ?? "";
  let example = opts.example?.trim() ?? "";
  // null: henüz üretilmedi (yapay zekâsız eklenen kartlar sonra enrichCards ile dolar)
  let emoji: string | null = null;
  let exampleTr: string | null = null;
  const profile = await getProfile();
  if (!back) {
    const { system, prompt } = buildCardPrompt(
      word,
      profile.cefrLevel,
      getLanguage(profile.nativeLanguage),
      targetPack(profile.targetLanguage),
      profile.learningGoal,
    );
    const draft = await callAI(prompt, CardSchema, { model: "fast", maxTokens: 800, system, task: "cards.draft" });
    front = draft.front.trim() || front;
    back = draft.back.trim();
    // Örnek dışarıdan geldiyse modelin çevirisi başka bir cümleye ait: sonra ayrıca çevrilir
    if (!example) {
      example = draft.example.trim();
      exampleTr = cleanTranslation(draft.exampleTr, example, getLanguage(profile.nativeLanguage));
    }
    emoji = isSingleEmoji(draft.emoji) ? draft.emoji.trim() : "";
  }

  const existing = await db.card.findUnique({ where: { profileId_front: { profileId: profile.id, front } } });
  if (existing) return { card: existing, created: false };

  const fresh = createEmptyCard(new Date());
  const card = await db.card.create({
    data: { profileId: profile.id, front, back, example, exampleTr, emoji, source: opts.source ?? "manual", due: fresh.due },
  });
  return { card, created: true };
}

/** Çeviri yoksa, ana dil Türkçe değilken Türkçe sızdıysa ya da cümlenin aynısıysa boş bırak. */
function cleanTranslation(text: string, example: string, lang: Language): string {
  const t = text.trim();
  if (!example || !t || looksTurkish(lang, t) || t.toLowerCase() === example.toLowerCase()) return "";
  return t;
}

const MISSING = { OR: [{ emoji: null }, { exampleTr: null }] };

/**
 * Emojisi ya da örnek cümle çevirisi henüz üretilmemiş kartları tamamlar (kartlar ekranında arka planda).
 * Uygun emoji olmayan kelimeler "" alır ve bir daha sorulmaz. Kalan kart sayısını döndürür.
 */
export async function enrichCards(limit = 8) {
  const profile = await getProfile();
  const profileId = profile.id;
  const target = targetPack(profile.targetLanguage);
  const where = { profileId, ...MISSING };
  const cards = await db.card.findMany({ where, orderBy: { due: "asc" }, take: limit });
  const lang = cards.length ? await getNativeLanguageForAI() : null;
  for (const c of cards) {
    if (!lang) break;
    // Örnek cümle yoksa ve emoji zaten varsa modele gerek yok
    if (!c.example && c.emoji !== null) {
      await db.card.update({ where: { id: c.id }, data: { exampleTr: "" } });
      continue;
    }
    let emoji = "";
    let exampleTr = "";
    try {
      const { system, prompt } = buildEnrichPrompt(c, lang, target);
      const out = await callAI(prompt, EnrichSchema, { model: "fast", maxTokens: 300, system, task: "cards.enrich" });
      if (isSingleEmoji(out.emoji)) emoji = out.emoji.trim();
      exampleTr = cleanTranslation(out.exampleTr, c.example, lang);
    } catch (err) {
      // Model yoksa ya da hata verdiyse şimdilik bırak; bir sonraki sefer tekrar denenir
      console.warn("[cards] kart tamamlanamadı:", c.front, (err as Error).message);
      break;
    }
    await db.card.update({
      where: { id: c.id },
      // Yalnızca eksik alanlar yazılır (ör. emojisi olan karta yalnızca çeviri)
      data: { ...(c.emoji === null && { emoji }), ...(c.exampleTr === null && { exampleTr }) },
    });
  }
  return db.card.count({ where });
}

/** Bütün kartlar ("Kelimelerim" listesi); süzme ve sıralama istemcide. */
export async function listCards() {
  const cards = await db.card.findMany({ where: { profileId: await getProfileId() }, orderBy: { createdAt: "desc" } });
  return cards.map(
    (c): CardListItem => ({
      id: c.id,
      front: c.front,
      back: c.back,
      example: c.example,
      exampleTr: c.exampleTr || null,
      emoji: c.emoji || null,
      source: c.source,
      state: c.state,
      due: c.due.toISOString(),
      lastReview: c.lastReview?.toISOString() ?? null,
      reps: c.reps,
      lapses: c.lapses,
      createdAt: c.createdAt.toISOString(),
    }),
  );
}

/** Kartın anlamını / örneğini düzelt. Örnek değişince çevirisi yeniden üretilmek üzere boşaltılır. */
export async function updateCard(id: number, data: { back?: string; example?: string; exampleTr?: string }) {
  const profileId = await getProfileId();
  const card = await db.card.findUniqueOrThrow({ where: { id, profileId } });
  const back = data.back?.trim().slice(0, 200);
  const example = data.example?.trim().slice(0, 400);
  const exampleTr = data.exampleTr?.trim().slice(0, 400);
  const exampleChanged = example !== undefined && example !== card.example;
  await db.card.update({
    where: { id, profileId },
    data: {
      ...(back && { back }),
      ...(example !== undefined && { example }),
      // Örnek değiştiyse ve yeni çeviri verilmediyse eski çeviri geçersiz: enrichCards yeniden çevirir
      ...(exampleTr !== undefined ? { exampleTr } : exampleChanged ? { exampleTr: example ? null : "" } : {}),
    },
  });
}

/**
 * Seçilen kartları hemen tekrar sırasına al (öne çekilmiş tekrar). FSRS erken tekrarı destekler:
 * aralık geçen süreye göre hesaplanır. Yeni kartlar zaten sırada (günlük yeni kart sınırına tabi).
 */
export async function requeueCards(ids: number[], now = new Date()) {
  const { count } = await db.card.updateMany({
    where: { profileId: await getProfileId(), id: { in: ids }, state: { not: State.New }, due: { gt: now } },
    data: { due: now },
  });
  return count;
}

export async function deleteCard(id: number) {
  await db.card.delete({ where: { id, profileId: await getProfileId() } });
}
