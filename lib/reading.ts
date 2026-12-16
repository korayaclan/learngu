import "server-only";
import { callAITracked } from "@/lib/ai";
import { addLabel, removeLabel } from "@/lib/ai-log";
import { addCard } from "@/lib/cards";
import { dayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { getProfile, getProfileId } from "@/lib/profile";
import { normalize, scriptCheck } from "@/lib/lesson-quality";
import {
  buildReadingPrompt,
  buildReadingQuestionFixPrompt,
  buildReadingVerifyPrompt,
  levelGuide,
  ReadingQuestionSchema,
  ReadingSchema,
  ReadingVerifySchema,
  type ReadingDraft,
  type ReadingQuestion,
} from "@/lib/prompts/reading";
import {
  READING_TOPICS,
  readingTopicLabel,
  type CompletedReadingDTO,
  type ReadingAnswer,
  type ReadingDTO,
  type ReadingStateDTO,
} from "@/lib/reading-types";
import type { Messages } from "@/lib/i18n";
import { getNativeLanguageForAI, getT } from "@/lib/i18n/server";
import { getLanguage } from "@/lib/languages";
import { targetPack, type TargetPack } from "@/lib/prompts/target";
import { markBlockCompleted } from "@/lib/study";
import type { Reading } from "@/lib/generated/prisma/client";
import { UserError } from "@/lib/user-error";

/**
 * Dinleme + okuma bloğu: seviyeye uygun metin üret → önce dinle ve dinleme sorularını cevapla
 * → metni aç, oku ve okuma sorularını cevapla → anahtar kelimeleri kartlara ekle.
 */

/** Metni okuyan Kokoro sesleri (lib/tts.ts TTS_VOICES'tan; her metinde biri seçilir). */
const NARRATORS = ["af_heart", "af_bella", "am_michael", "am_fenrir", "bf_emma", "bm_george"];

type StoredReading = {
  draft: ReadingDraft;
  voice: string;
  answers: Record<number, ReadingAnswer>;
  flags: number[];
  revealed: boolean;
  /** Kartlara eklenen anahtar kelimelerin sırası */
  added: number[];
};

function parse(r: Reading): StoredReading {
  const c = JSON.parse(r.content) as Partial<StoredReading>;
  return {
    draft: c.draft as ReadingDraft,
    voice: c.voice ?? NARRATORS[0],
    answers: c.answers ?? {},
    flags: c.flags ?? [],
    revealed: c.revealed ?? false,
    added: c.added ?? [],
  };
}

async function toDTO(r: Reading): Promise<ReadingDTO> {
  const c = parse(r);
  const t = await getT();
  return {
    id: r.id,
    date: r.date,
    level: r.level,
    topic: r.topic,
    topicLabel: readingTopicLabel(r.topic, t),
    titleEn: c.draft.titleEn,
    titleTr: c.draft.titleTr,
    paragraphs: c.draft.paragraphs,
    voice: c.voice,
    questions: c.draft.questions.map(({ part, question, options }) => ({ part, question, options })),
    keyWords: c.draft.keyWords.map((k, i) => ({ ...k, added: c.added.includes(i) })),
    answers: c.answers,
    flags: c.flags,
    revealed: c.revealed,
    score: r.score,
  };
}

function toCompletedDTO(r: Reading, t: Messages): CompletedReadingDTO {
  const c = parse(r);
  return {
    id: r.id,
    date: r.date,
    topic: r.topic,
    topicLabel: readingTopicLabel(r.topic, t),
    titleEn: c.draft.titleEn,
    titleTr: c.draft.titleTr,
    score: r.score ?? 0,
    total: c.draft.questions.length,
  };
}

async function save(id: number, c: StoredReading, score?: number | null) {
  return db.reading.update({
    where: { id, profileId: await getProfileId() },
    data: { content: JSON.stringify(c), ...(score !== undefined ? { score } : {}) },
  });
}

/** Son metinlerde en az kullanılan konu (aynı konudan art arda metin gelmesin). */
async function suggestTopic() {
  const recent = await db.reading.findMany({
    where: { profileId: await getProfileId() },
    orderBy: { id: "desc" },
    take: READING_TOPICS.length - 1,
    select: { topic: true },
  });
  const used = new Set(recent.map((r) => r.topic));
  const fresh = READING_TOPICS.filter((t) => !used.has(t.key));
  const pool = fresh.length ? fresh : READING_TOPICS;
  return pool[Math.floor(Math.random() * pool.length)].key;
}

export async function getReadingState(): Promise<ReadingStateDTO> {
  const profileId = await getProfileId();
  const [t, activeReading, completedRows, suggestedTopic] = await Promise.all([
    getT(),
    db.reading.findFirst({ where: { profileId, date: dayKey(), score: null }, orderBy: { id: "desc" } }),
    db.reading.findMany({ where: { profileId, score: { not: null } }, orderBy: { id: "desc" }, take: 20 }),
    suggestTopic(),
  ]);
  return {
    reading: activeReading ? await toDTO(activeReading) : null,
    completedReadings: completedRows.map((r) => toCompletedDTO(r, t)),
    topics: READING_TOPICS.map(({ key }) => ({ key, label: t.readingTopics[key] ?? key })),
    suggestedTopic,
  };
}

/** Aktif ya da tamamlanan bir okuma oturumunu sil. */
export async function deleteReading(id: number) {
  await db.reading.deleteMany({ where: { id, profileId: await getProfileId() } });
}

// ── Kalite ──────────────────────────────────────────────────────

type Problem = { index: number; code: string; text: string; fatal: boolean };

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const TF = /^(true|false|yes|no|vrai|faux|oui|non|верно|неверно|да|нет)$/i;
const YES = /^(true|yes|vrai|oui|верно|да)$/i;
const isTrueFalse = (q: ReadingQuestion) => q.options.length === 2 && q.options.every((o) => TF.test(o.trim()));

/** Kodla düzeltilebilenler: boş/yinelenen şıklar, cevap şıklarda yok, şık sırası (model cevabı hep başa koyuyor). */
function sanitizeQuestion(q: ReadingQuestion, t: TargetPack): { q: ReadingQuestion; issue: string | null } {
  const options = [...new Set(q.options.map((o) => o.trim()).filter(Boolean))];
  const answer = q.answer.trim();
  const match = options.find((o) => normalize(o) === normalize(answer));
  let issue: string | null = null;
  if (!match) {
    options.push(answer);
    issue = "answer_not_in_options";
  }
  let fixed = { ...q, question: q.question.trim(), answer: match ?? answer, options };
  // Fazla şık: cevap + 2 yanlış şık kalsın
  if (options.length > 3) {
    const wrong = shuffle(options.filter((o) => o !== fixed.answer)).slice(0, 2);
    fixed = { ...fixed, options: [fixed.answer, ...wrong] };
    issue ??= "too_many_options";
  }
  if (isTrueFalse(fixed)) {
    // "Is the feature ready?" gibi soru cümlesinde Doğru/Yanlış yerine Evet/Hayır (hedef dilde)
    const asks = fixed.question.endsWith("?") && !/^(true or false|vrai ou faux|верно или нет)/i.test(fixed.question);
    const yes = YES.test(fixed.answer.trim());
    const [a, b] = asks ? t.reading.yesNo : t.reading.trueFalse;
    return { q: { ...fixed, options: [a, b], answer: yes ? a : b }, issue };
  }
  return { q: { ...fixed, options: shuffle(fixed.options) }, issue };
}

function questionProblems(qs: ReadingQuestion[], lang: string, t: TargetPack): Problem[] {
  const problems: Problem[] = [];
  const sc = scriptCheck(lang, t.scripts);
  const seen = new Set<string>();
  qs.forEach((q, i) => {
    if ([q.question, q.answer, ...q.options].some((t) => sc.en.test(t)) || sc.native.test(q.explanationTr)) {
      problems.push({ index: i, code: "foreign_script", text: "it contains characters of another language.", fatal: true });
    }
    if (q.options.length < 2 || q.options.length > 3) {
      problems.push({ index: i, code: "bad_options", text: "it must have 3 options (or True/False).", fatal: true });
    }
    const key = normalize(q.question);
    if (seen.has(key)) problems.push({ index: i, code: "duplicate_question", text: "it repeats another question.", fatal: false });
    seen.add(key);
  });
  return problems;
}

/** Denetçi soruları cevap anahtarını görmeden metinden cevaplar; anahtarla uyuşmayan soru şüphelidir. */
async function verifyQuestions(text: string, qs: { q: ReadingQuestion; index: number }[]): Promise<Problem[]> {
  if (!qs.length) return [];
  const { system, prompt } = buildReadingVerifyPrompt(
    text,
    qs.map(({ q }, n) => ({ n: n + 1, question: q.question, options: q.options })),
  );
  const { data } = await callAITracked(prompt, ReadingVerifySchema, {
    system,
    model: "fast",
    maxTokens: 600,
    task: "reading.verify",
  });
  const problems: Problem[] = [];
  qs.forEach(({ q, index }, n) => {
    const item = data.items.find((it) => it.n === n + 1);
    if (!item) return;
    if (normalize(item.answer) === normalize(q.answer)) return;
    const said = q.options.find((o) => normalize(o) === normalize(item.answer));
    problems.push({
      index,
      code: "verifier_disagrees",
      text: said
        ? `a checker reading the text chose "${said}", not "${q.answer}" — the text does not clearly support only one option.`
        : "a checker could not find exactly one correct option in the text.",
      fatal: false,
    });
  });
  return problems;
}

const textOf = (d: ReadingDraft) => d.paragraphs.join("\n\n");
const wordCount = (d: ReadingDraft) => textOf(d).split(/\s+/).filter(Boolean).length;

/** Metin seviyenin kelime aralığının çok dışında mı? */
function lengthIssue(d: ReadingDraft, level: string, t: TargetPack): "short" | "long" | null {
  const [min, max] = levelGuide(level, t).words.split("-").map(Number);
  const n = wordCount(d);
  return n < min * 0.75 ? "short" : n > max * 1.4 ? "long" : null;
}

/**
 * Üretilen metni kontrol et; sorunlu soruları tek tek yeniden yazdır (en fazla 2 deneme, yenisi de denetlenir).
 * Düzelmeyen soru çıkarılır. Model hata verirse elde olanla devam edilir.
 */
async function ensureReadingQuality(raw: ReadingDraft, level: string, lang: string, t: TargetPack) {
  const reasons = new Set<string>();
  const sc = scriptCheck(lang, t.scripts);
  if ([raw.titleEn, ...raw.paragraphs].some((t) => sc.en.test(t)) || sc.native.test(raw.titleTr)) reasons.add("foreign_script");
  const draft: ReadingDraft = {
    ...raw,
    titleEn: sc.cleanEn(raw.titleEn),
    titleTr: sc.cleanNative(raw.titleTr),
    paragraphs: raw.paragraphs.map(sc.cleanEn).filter(Boolean),
    keyWords: raw.keyWords.filter((k) => !sc.en.test(k.word) && !sc.native.test(k.meaningTr)),
    questions: raw.questions.map((q) => {
      const { q: fixed, issue } = sanitizeQuestion(q, t);
      if (issue) reasons.add(issue);
      return fixed;
    }),
  };
  if (draft.keyWords.length < raw.keyWords.length) reasons.add("foreign_script");

  // Uzunluk seviyeye uygun mu? (kısa metni createReading bir kez yeniden ürettirir; burada yalnızca etiket)
  if (lengthIssue(draft, level, t)) reasons.add("length_off");

  const text = textOf(draft);
  const questions = [...draft.questions];
  const rules = questionProblems(questions, lang, t);
  let verified: Problem[] = [];
  try {
    verified = await verifyQuestions(text, questions.map((q, index) => ({ q, index })));
  } catch (e) {
    console.warn("[reading] denetçi çalışmadı:", (e as Error).message);
  }
  const problems = [...rules, ...verified];
  for (const p of problems) reasons.add(p.code);

  // Önce kesin hatalı (fatal) sorular; en fazla 5 soru yeniden yazdırılır, kalanlar düzelmemiş sayılır.
  const isFatal = (i: number) => problems.some((p) => p.index === i && p.fatal);
  const flagged = [...new Set(problems.map((p) => p.index))].sort((a, b) => Number(isFatal(b)) - Number(isFatal(a)) || a - b);
  const bad = flagged.slice(0, 5);
  const unresolved = new Set<number>(flagged.slice(5));
  for (const i of bad) {
    let problem = problems.filter((p) => p.index === i).map((p) => p.text).join(" ");
    let fixed = false;
    for (let attempt = 0; attempt < 2 && !fixed; attempt++) {
      try {
        const { system, prompt } = buildReadingQuestionFixPrompt({
          text,
          level,
          part: questions[i].part,
          problem,
          avoid: questions.map((q) => q.question),
          lang: await getNativeLanguageForAI(),
          target: t,
        });
        const { data } = await callAITracked(prompt, ReadingQuestionSchema, {
          system,
          model: "smart",
          effort: "low",
          maxTokens: 500,
          task: "reading.fix",
        });
        const candidate = sanitizeQuestion({ ...data, part: questions[i].part }, t).q;
        const trial = questions.map((q, j) => (j === i ? candidate : q));
        const own = [
          ...questionProblems(trial, lang, t).filter((p) => p.index === i),
          ...(await verifyQuestions(text, [{ q: candidate, index: i }]).catch(() => [])),
        ];
        if (!own.length) {
          questions[i] = candidate;
          fixed = true;
        } else {
          problem = own.map((p) => p.text).join(" ");
        }
      } catch (e) {
        console.warn(`[reading] soru ${i + 1} yeniden yazılamadı:`, (e as Error).message);
        break;
      }
    }
    if (!fixed) unresolved.add(i);
  }

  // Düzelmeyen sorular çıkarılır (en az 4 soru kalsın: denetçi de yanılabilir).
  const droppable = [...unresolved];
  const dropped = questions.length - droppable.length >= 4 ? droppable : droppable.filter(isFatal);
  const final: ReadingDraft = { ...draft, questions: questions.filter((_, i) => !dropped.includes(i)) };

  const complete =
    final.questions.length === 7 &&
    final.keyWords.length === 5 &&
    unresolved.size === 0 &&
    !reasons.has("length_off") &&
    ReadingSchema.safeParse(final).success;
  return {
    draft: final,
    reasons: [...reasons].sort(),
    source: (verified.length ? "verifier" : "rule") as "verifier" | "rule",
    corrected: reasons.size && complete ? final : null,
    rewritten: bad.filter((i) => !unresolved.has(i)),
    dropped,
  };
}

// ── İşlemler ────────────────────────────────────────────────────

/** Yeni metin üret ve kaydet. Konu verilmezse son metinlerde kullanılmayan bir konu seçilir. */
export async function createReading(topic?: string) {
  const key = READING_TOPICS.some((t) => t.key === topic) ? topic : await suggestTopic();
  const chosen = READING_TOPICS.find((t) => t.key === key)!;
  const [profile, recentReadings] = await Promise.all([
    getProfile(),
    db.reading.findMany({ where: { profileId: await getProfileId() }, orderBy: { id: "desc" }, take: 10, select: { content: true } }),
  ]);
  const avoidTitles = recentReadings.map((r) => (JSON.parse(r.content) as StoredReading).draft.titleEn);
  const t = targetPack(profile.targetLanguage);

  const { system, prompt } = buildReadingPrompt({
    level: profile.cefrLevel,
    topicHint: chosen.hint,
    avoidTitles,
    lang: getLanguage(profile.nativeLanguage),
    target: t,
  });
  const generate = (p: string) =>
    callAITracked(p, ReadingSchema, { system, model: "smart", effort: "medium", maxTokens: 3500, task: "reading.generate" });
  let { data, callId } = await generate(prompt);

  // Çok kısa metin (8B model sık yapıyor): bir kez, uzunluğu açıkça söyleyerek yeniden üret.
  if (lengthIssue(data, profile.cefrLevel, t) === "short") {
    const min = levelGuide(profile.cefrLevel, t).words.split("-")[0];
    const retry = await generate(
      `${prompt}\nIMPORTANT: your last text had only ${wordCount(data)} words. Write at least ${min} words in 3 paragraphs, with more concrete details.`,
    ).catch(() => null);
    if (retry && wordCount(retry.data) > wordCount(data)) {
      const ok = !lengthIssue(retry.data, profile.cefrLevel, t);
      await addLabel(callId, { verdict: "bad", source: "rule", reason: "too_short", corrected: ok ? retry.data : undefined });
      ({ data, callId } = retry);
    }
  }

  const { draft, reasons, source, corrected, rewritten, dropped } = await ensureReadingQuality(data, profile.cefrLevel, profile.nativeLanguage ?? "tr", t);
  if (reasons.length) {
    await addLabel(callId, { verdict: "bad", source, reason: reasons.join("+"), corrected: corrected ?? undefined });
    const list = (xs: number[]) => xs.map((i) => i + 1).join(", ") || "-";
    console.log(`[reading] kalite: ${reasons.join(", ")} · yeniden yazılan: ${list(rewritten)} · çıkarılan: ${list(dropped)}`);
  }

  const reading = await db.reading.create({
    data: {
      profileId: profile.id,
      date: dayKey(),
      level: profile.cefrLevel,
      topic: chosen.key,
      aiCallId: callId,
      content: JSON.stringify({
        draft,
        voice: NARRATORS[Math.floor(Math.random() * NARRATORS.length)],
        answers: {},
        flags: [],
        revealed: false,
        added: [],
      } satisfies StoredReading),
    },
  });
  return toDTO(reading);
}

export async function getReading(id: number) {
  return toDTO(await db.reading.findUniqueOrThrow({ where: { id, profileId: await getProfileId() } }));
}

/** Dinleme bölümü bitti: metni göster. */
export async function revealReading(id: number) {
  const r = await db.reading.findUniqueOrThrow({ where: { id, profileId: await getProfileId() } });
  const c = parse(r);
  if (c.revealed) return toDTO(r);
  return toDTO(await save(id, { ...c, revealed: true }));
}

/** Soruyu cevapla (çoktan seçmeli: birebir karşılaştırma, model gerekmez). */
export async function answerReading(id: number, index: number, given: string) {
  const updated = await db.$transaction(async (tx) => {
    const r = await tx.reading.findUniqueOrThrow({ where: { id, profileId: await getProfileId() } });
    const c = parse(r);
    const q = c.draft.questions[index];
    if (!q) throw new UserError("notFound", 404);
    if (c.answers[index]) return r;
    const correct = normalize(given) === normalize(q.answer);
    const answers = { ...c.answers, [index]: { given, correct, answer: q.answer, explanationTr: q.explanationTr } };
    const done = Object.keys(answers).length >= c.draft.questions.length;
    return tx.reading.update({
      where: { id, profileId: await getProfileId() },
      data: {
        // Dinleme soruları bitince metin açılır.
        content: JSON.stringify({
          ...c,
          answers,
          revealed:
            c.revealed ||
            c.draft.questions.every((qq, i) => qq.part !== "listening" || answers[i] !== undefined),
        } satisfies StoredReading),
        score: done ? Object.values(answers).filter((a) => a.correct).length : null,
      },
    });
  });
  if (updated.score !== null) {
    await markBlockCompleted("listening");
    if (!parse(updated).flags.length && updated.aiCallId) {
      await addLabel(updated.aiCallId, { verdict: "good", source: "rule", reason: "completed_no_flags" });
    }
  }
  return toDTO(updated);
}

/** "Bu soru hatalı": metni üreten çağrıya kullanıcı etiketi. */
export async function flagReadingQuestion(id: number, index: number, flagged: boolean) {
  const r = await db.reading.findUniqueOrThrow({ where: { id, profileId: await getProfileId() } });
  const c = parse(r);
  if (!c.draft.questions[index]) throw new UserError("notFound", 404);
  const flags = new Set(c.flags);
  if (flagged) flags.add(index);
  else flags.delete(index);
  const updated = await save(id, { ...c, flags: [...flags].sort((a, b) => a - b) });

  const reason = `question_flagged:${index}`;
  if (flagged) {
    await addLabel(r.aiCallId, { verdict: "bad", source: "user", reason });
    await removeLabel(r.aiCallId, "rule", "completed_no_flags");
  } else {
    await removeLabel(r.aiCallId, "user", reason);
    if (updated.score !== null && !flags.size) {
      await addLabel(r.aiCallId, { verdict: "good", source: "rule", reason: "completed_no_flags" });
    }
  }
  return toDTO(updated);
}

/** Anahtar kelimeyi kartlara ekle: anlam metinden gelir, örnek cümle metinden alınır (model çağrılmaz). */
export async function addReadingWord(id: number, index: number) {
  const r = await db.reading.findUniqueOrThrow({ where: { id, profileId: await getProfileId() } });
  const c = parse(r);
  const k = c.draft.keyWords[index];
  if (!k) throw new UserError("notFound", 404);
  const sentences = c.draft.paragraphs.join(" ").match(/[^.!?]+[.!?]+/g) ?? [];
  const head = k.word.toLowerCase().split(/\s+/)[0].slice(0, Math.max(3, k.word.length - 2));
  const example = sentences.find((s) => s.toLowerCase().includes(head))?.trim() ?? "";
  const { card, created } = await addCard(k.word, { source: "reading", back: k.meaningTr, example });
  const updated = c.added.includes(index) ? r : await save(id, { ...c, added: [...c.added, index] });
  return { reading: await toDTO(updated), card: { front: card.front, back: card.back, created } };
}
