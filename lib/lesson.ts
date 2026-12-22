import "server-only";
import { callAI, callAITracked } from "@/lib/ai";
import { addLabel, removeLabel } from "@/lib/ai-log";
import { dayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { getProfile, getProfileId, getTargetPack } from "@/lib/profile";
import { targetPack } from "@/lib/prompts/target";
import { getWeakTopicScores } from "@/lib/learning";
import { markBlockCompleted } from "@/lib/study";
import type { AnswerResult, CompletedLessonDTO, LessonDTO, LessonStateDTO, TopicOption } from "@/lib/lesson-types";
import { getLocale, getNativeLanguageForAI } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n";
import { getLanguage } from "@/lib/languages";
import { mistakeLabel, type MistakeType } from "@/lib/mistake-types";
import {
  buildLessonPrompt,
  AnswerCheckSchema,
  AnswerFeedbackSchema,
  buildAnswerCheckPrompt,
  buildAnswerFeedbackPrompt,
  LessonSchema,
  type LessonDraft,
} from "@/lib/prompts/lesson";
import { ensureLessonQuality, normalize, repairExercise } from "@/lib/lesson-quality";

export { normalize, repairBlank } from "@/lib/lesson-quality";
import type { Lesson } from "@/lib/generated/prisma/client";
import { UserError } from "@/lib/user-error";

/**
 * Ders konusu olabilecek hata türleri: hedef dilin paketinden (lib/prompts/target.ts lessonTopics).
 * Sıra, hiç hata kaydı yokken izlenecek müfredat sırasıdır (A2 → B2).
 */
async function lessonTopics(): Promise<MistakeType[]> {
  return Object.keys((await getTargetPack()).lessonTopics) as MistakeType[];
}

/** flags: kullanıcının "Bu soru hatalı" diye işaretlediği alıştırmalar. */
type StoredContent = { draft: LessonDraft; answers: Record<number, AnswerResult>; flags?: number[] };

function parseContent(l: Lesson): StoredContent {
  const parsed = JSON.parse(l.content) as Partial<StoredContent>;
  const draft = parsed.draft as LessonDraft;
  // Onarım eklenmeden önce üretilmiş derslerdeki boşluk/cevap uyumsuzluklarını da düzelt (idempotent).
  const exercises = draft.exercises.map((ex) => repairExercise(ex).ex);
  return { draft: { ...draft, exercises }, answers: parsed.answers ?? {}, flags: parsed.flags ?? [] };
}

async function toDTO(l: Lesson): Promise<LessonDTO> {
  const { draft, answers, flags = [] } = parseContent(l);
  const locale = await getLocale();
  return {
    id: l.id,
    date: l.date,
    topic: l.topic,
    topicLabel: mistakeLabel(l.topic, locale),
    titleTr: draft.titleTr,
    explanationTr: draft.explanationTr,
    examples: draft.examples,
    // Cevaplar, alıştırma cevaplanana kadar tarayıcıya gönderilmez.
    exercises: draft.exercises.map(({ kind, prompt, options }) => ({ kind, prompt, options })),
    answers,
    flags,
    score: l.score,
  };
}

function toCompletedDTO(l: Lesson, locale: Locale): CompletedLessonDTO {
  const { draft } = parseContent(l);
  return {
    id: l.id,
    date: l.date,
    topic: l.topic,
    topicLabel: mistakeLabel(l.topic, locale),
    titleTr: draft.titleTr,
    score: l.score ?? 0,
    total: draft.exercises.length,
  };
}

/** Konu listesi: zayıf konu puanına göre, sonra müfredat sırasına göre. */
async function getTopicOptions(): Promise<TopicOption[]> {
  const scores = new Map((await getWeakTopicScores()).map((s) => [s.type, s.score]));
  const locale = await getLocale();
  return (await lessonTopics()).map((type, i) => ({ type, label: mistakeLabel(type, locale), score: scores.get(type) ?? 0, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ type, label, score }) => ({ type, label, score: Math.round(score * 10) / 10 }));
}

/**
 * Günün konusu (PLAN.md "Öğrenme motoru" 2): en yüksek zayıf konu puanı.
 * Hiç hata yoksa müfredattaki, en uzun süredir işlenmemiş konu.
 */
async function pickTopic(options: TopicOption[]): Promise<string> {
  if ((options[0]?.score ?? 0) > 0) return options[0].type;
  const recent = await db.lesson.findMany({
    where: { profileId: await getProfileId() },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { topic: true },
  });
  const taught = recent.map((r) => r.topic);
  const topics = await lessonTopics();
  const fresh = topics.find((t) => !taught.includes(t));
  if (fresh) return fresh;
  // Hepsi işlendiyse en eski işleneni seç
  return [...topics].sort((a, b) => taught.indexOf(b) - taught.indexOf(a))[0];
}

export async function getLessonState(): Promise<LessonStateDTO> {
  const profileId = await getProfileId();
  const [activeLesson, completedRows, topics, locale] = await Promise.all([
    db.lesson.findFirst({ where: { profileId, date: dayKey(), score: null }, orderBy: { createdAt: "desc" } }),
    db.lesson.findMany({ where: { profileId, score: { not: null } }, orderBy: { createdAt: "desc" }, take: 20 }),
    getTopicOptions(),
    getLocale(),
  ]);
  return {
    lesson: activeLesson ? await toDTO(activeLesson) : null,
    completedLessons: completedRows.map((l) => toCompletedDTO(l, locale)),
    suggestedTopic: await pickTopic(topics),
    topics,
  };
}

export async function getLesson(id: number) {
  return toDTO(await db.lesson.findUniqueOrThrow({ where: { id, profileId: await getProfileId() } }));
}

/** Tamamlanan ya da eski bir dersi sil. */
export async function deleteLesson(id: number) {
  await db.lesson.deleteMany({ where: { id, profileId: await getProfileId() } });
}

/** Yeni ders üret ve kaydet. Konu verilmezse günün zayıf konusu seçilir. */
export async function createLesson(topic?: string) {
  const options = await getTopicOptions();
  const chosen = topic && (await lessonTopics()).includes(topic as MistakeType) ? topic : await pickTopic(options);
  const [profile, recentCards] = await Promise.all([
    getProfile(),
    db.card.findMany({ where: { profileId: await getProfileId() }, orderBy: { createdAt: "desc" }, take: 30, select: { front: true } }),
  ]);
  const target = targetPack(profile.targetLanguage);

  const { system, prompt } = buildLessonPrompt({
    topic: chosen,
    cefrLevel: profile.cefrLevel,
    recentWords: recentCards.map((c) => c.front),
    lang: getLanguage(profile.nativeLanguage),
    target,
    learningGoal: profile.learningGoal,
  });
  const { data, callId } = await callAITracked(prompt, LessonSchema, {
    system,
    model: "smart",
    effort: "medium",
    maxTokens: 4500,
    task: "lesson.generate",
  });
  const { draft, reasons, source, corrected, dropped, rewritten } = await ensureLessonQuality(data, { system, prompt }, profile.nativeLanguage ?? "tr", target);
  if (reasons.length) {
    // Tek etiket (dışa aktarma tek "bad" etiketin düzeltmesini kullanır). Düzeltilmiş hal tam ve
    // sorunsuzsa aynı girdinin doğru cevabı olarak saklanır.
    await addLabel(callId, { verdict: "bad", source, reason: reasons.join("+"), corrected: corrected ?? undefined });
  }
  if (reasons.length) {
    const list = (xs: number[]) => xs.map((i) => i + 1).join(", ") || "-";
    console.log(`[lesson] kalite: ${reasons.join(", ")} · yeniden yazılan: ${list(rewritten)} · çıkarılan: ${list(dropped)}`);
  }

  const lesson = await db.lesson.create({
    data: {
      profileId: profile.id,
      date: dayKey(),
      topic: chosen,
      aiCallId: callId,
      content: JSON.stringify({ draft, answers: {}, flags: [] } satisfies StoredContent),
    },
  });
  return toDTO(lesson);
}


/** "We ___ the bug yet. (not fix)" + "haven't fixed" → "We haven't fixed the bug yet." */
function fillBlank(prompt: string, value: string) {
  return prompt
    .replace(/\s*\([^)]*\)/g, "") // ipucu parantezlerini at: "(be)", "(not fix)"
    .replace(/_{2,}/, value.trim())
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
}

/** Aynı kelimenin başka biçimi mi? go/goes, fix/fixed, live/lived (went/go gibi düzensizleri yakalamaz). */
function sameStem(x: string, y: string) {
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length < 2 || short === long) return false;
  let k = 0;
  while (k < short.length && short[k] === long[k]) k++;
  return k === short.length || (k >= 3 && k >= short.length - 1);
}

/**
 * Öğrencinin cevabı ile doğru cevabın kelime farkı (en uzun ortak alt dizi):
 * same = doğru kısımlar, wrongForm = yanlış biçimde yazılan kelimeler, extra = fazla, missing = eksik.
 */
export function wordDiff(given: string, answer: string) {
  const a = normalize(given).split(" ").filter(Boolean);
  const b = normalize(answer).split(" ").filter(Boolean);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const same: string[] = [];
  let extra: string[] = [];
  let missing: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      same.push(a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) extra.push(a[i++]);
    else missing.push(b[j++]);
  }
  extra = [...extra, ...a.slice(i)];
  missing = [...missing, ...b.slice(j)];
  const wrongForm: [string, string][] = [];
  for (const x of [...extra]) {
    const y = missing.find((m) => sameStem(x, m));
    if (!y) continue;
    wrongForm.push([x, y]);
    extra = extra.filter((e) => e !== x);
    missing = missing.filter((m) => m !== y);
  }
  // "didn't" → "did not": tek başına "not" ya da artikel "doğru kısım" sayılmasın.
  const meaningful = same.some((w) => !FILLER_WORDS.has(w)) ? same : [];
  return { same: meaningful, wrongForm, extra, missing };
}

const FILLER_WORDS = new Set(["not", "a", "an", "the", "to"]);

/** Model tırnakları bazen bozuyor: ''go'' → 'go', baştaki eksik tırnağı tamamla. */
function tidyQuotes(text: string) {
  let t = text.trim().replace(/[‘’]/g, "'").replace(/'{2,}/g, "'");
  if ((t.match(/'/g)?.length ?? 0) % 2 === 1 && /^[^'\s]+(\s[^'\s]+)?'/.test(t)) t = `'${t}`;
  return t;
}

/** Yanlış boşluk/şık cevabı için öğrencinin kendi cevabına özel açıklama. Model çalışmazsa boş kalır. */
async function answerFeedback(exercise: string, given: string, answer: string, ruleTr: string, topic: string) {
  const { system, prompt } = buildAnswerFeedbackPrompt({
    exercise,
    learnerAnswer: given,
    correctAnswer: answer,
    ...wordDiff(given, answer),
    ruleTr,
    topic,
    lang: await getNativeLanguageForAI(),
    target: await getTargetPack(),
  });
  try {
    const { feedbackTr } = await callAI(prompt, AnswerFeedbackSchema, {
      system,
      model: "fast",
      maxTokens: 300,
      task: "lesson.feedback",
    });
    return tidyQuotes(feedbackTr) || undefined;
  } catch (e) {
    console.warn("[lesson] geri bildirim üretilemedi:", (e as Error).message);
    return undefined;
  }
}

/** Bir alıştırmayı değerlendir; yanlışsa Mistake kaydı oluştur. Güncel dersi döndürür. */
export async function answerExercise(lessonId: number, index: number, given: string): Promise<LessonDTO> {
  const profileId = await getProfileId();
  const lesson = await db.lesson.findUniqueOrThrow({ where: { id: lessonId, profileId } });
  const content = parseContent(lesson);
  const ex = content.draft.exercises[index];
  if (!ex) throw new UserError("notFound", 404);
  if (content.answers[index]) return toDTO(lesson); // zaten cevaplandı

  const value = given.trim();
  let result: AnswerResult;

  const isSentence = ex.kind === "translate";
  const learnerSentence = isSentence ? value : fillBlank(ex.prompt, value);
  const exact =
    normalize(value) === normalize(ex.answer) ||
    // Boşluklu alıştırmada bütün cümleyi yazdıysa da kabul et
    (!isSentence && normalize(value) === normalize(fillBlank(ex.prompt, ex.answer)));

  if (exact) {
    result = { given: value, correct: true, answer: ex.answer, explanationTr: ex.explanationTr };
  } else if (!value) {
    result = { given: value, correct: false, answer: ex.answer, explanationTr: ex.explanationTr };
  } else {
    // Birebir tutmadı: başka bir doğru cevap olabilir. Model cümleyi düzeltir,
    // düzeltme öğrencinin cümlesini değiştirmediyse cevap doğrudur.
    const { system, prompt } = buildAnswerCheckPrompt({
      kind: ex.kind,
      exercise: ex.prompt,
      reference: ex.answer,
      learnerSentence,
      lang: await getNativeLanguageForAI(),
      target: await getTargetPack(),
      topic: lesson.topic,
    });
    const check = await callAI(prompt, AnswerCheckSchema, { system, model: "fast", maxTokens: 600, task: "lesson.check" });
    const correct = normalize(check.corrected) === normalize(learnerSentence);
    result = {
      given: value,
      correct,
      answer: ex.answer,
      corrected: correct || !isSentence ? undefined : check.corrected,
      // Doğruysa modelin açıklaması bazen kendisiyle çelişiyor; kuralın kendi açıklamasını göster.
      // Yanlış çeviride modelin açıklaması öğrencinin cümlesine özel; boşluklularda ayrıca kişisel geri bildirim üretilir.
      feedbackTr: !correct && isSentence ? check.explanationTr : undefined,
      explanationTr: correct ? `Bu cevap da doğru. ${ex.explanationTr}` : ex.explanationTr,
    };
    if (!correct && !isSentence) {
      result.feedbackTr = await answerFeedback(ex.prompt, value, ex.answer, ex.explanationTr, lesson.topic);
    }
  }

  if (!result.correct) {
    await db.mistake.create({
      data: {
        profileId,
        original: isSentence ? value : fillBlank(ex.prompt, value || "___"),
        corrected: isSentence ? (result.corrected ?? ex.answer) : fillBlank(ex.prompt, ex.answer),
        type: lesson.topic,
        explanationTr: result.feedbackTr ?? result.explanationTr,
        source: "lesson",
        aiCallId: lesson.aiCallId,
      },
    });
  }

  // Yapay zekâ kontrolü sürerken başka alıştırmalar cevaplanmış olabilir:
  // güncel içeriği yeniden okuyup birleştirerek yaz (aynı anda gelen cevaplar birbirini silmesin).
  const updated = await db.$transaction(async (tx) => {
    const fresh = parseContent(await tx.lesson.findUniqueOrThrow({ where: { id: lessonId } }));
    const answers = { [index]: result, ...fresh.answers };
    const done = Object.keys(answers).length >= fresh.draft.exercises.length;
    return tx.lesson.update({
      where: { id: lessonId },
      data: {
        content: JSON.stringify({ draft: fresh.draft, answers, flags: fresh.flags } satisfies StoredContent),
        score: done ? Object.values(answers).filter((a) => a.correct).length : null,
      },
    });
  });
  if (updated.score !== null) {
    await markBlockCompleted("lesson");
    // Ders hatalı soru işaretlenmeden bittiyse üretilen ders iyi bir örnek sayılır.
    if (!parseContent(updated).flags?.length) {
      await addLabel(updated.aiCallId, { verdict: "good", source: "rule", reason: "completed_no_flags" });
    }
  }
  return toDTO(updated);
}

/**
 * "Bu soru hatalı": alıştırmayı işaretler ya da işareti kaldırır.
 * Dersi üreten çağrıya kullanıcı etiketi eklenir; bu sorudan doğan hata kaydı zayıf konu puanına sayılmaz.
 */
export async function flagExercise(lessonId: number, index: number, flagged: boolean): Promise<LessonDTO> {
  const profileId = await getProfileId();
  const updated = await db.$transaction(async (tx) => {
    const lesson = await tx.lesson.findUniqueOrThrow({ where: { id: lessonId, profileId } });
    const content = parseContent(lesson);
    if (!content.draft.exercises[index]) throw new UserError("notFound", 404);
    const flags = new Set(content.flags);
    if (flagged) flags.add(index);
    else flags.delete(index);
    return tx.lesson.update({
      where: { id: lessonId },
      data: { content: JSON.stringify({ ...content, flags: [...flags].sort((a, b) => a - b) } satisfies StoredContent) },
    });
  });

  const content = parseContent(updated);
  const ex = content.draft.exercises[index];
  const reason = `exercise_flagged:${index}`;
  if (flagged) {
    await addLabel(updated.aiCallId, { verdict: "bad", source: "user", reason });
    await removeLabel(updated.aiCallId, "rule", "completed_no_flags");
  } else {
    await removeLabel(updated.aiCallId, "user", reason);
    if (updated.score !== null && !content.flags?.length) {
      await addLabel(updated.aiCallId, { verdict: "good", source: "rule", reason: "completed_no_flags" });
    }
  }

  // Bu sorudan doğan hata kaydı (varsa)
  if (updated.aiCallId) {
    const correctSentence = ex.kind === "translate" ? null : fillBlank(ex.prompt, ex.answer);
    const answer = content.answers[index];
    const candidates = await db.mistake.findMany({
      where: { profileId, source: "lesson", aiCallId: updated.aiCallId },
      select: { id: true, original: true, corrected: true },
    });
    const own = candidates.filter((m) =>
      correctSentence
        ? m.corrected === correctSentence
        : answer && m.original === answer.given,
    );
    if (own.length) {
      await db.mistake.updateMany({ where: { id: { in: own.map((m) => m.id) } }, data: { flaggedWrong: flagged } });
    }
  }
  return toDTO(updated);
}
