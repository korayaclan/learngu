import { z } from "zod";
import type { Language } from "@/lib/languages";
import { mistakeLabel } from "@/lib/mistake-types";
import { examplesNote, nativeLanguageRule, scriptRule } from "@/lib/prompts/lang";
import { targetFieldRule, type TargetPack } from "@/lib/prompts/target";
import { getLearningGoalMeta } from "@/lib/learning-goal";

/** Günlük ders üretici (PLAN.md "Yapay zekâ promptları" 2). */
export const ExerciseSchema = z.object({
  kind: z.enum(["multiple_choice", "fill_blank", "translate"]),
  prompt: z
    .string()
    .describe(
      `multiple_choice / fill_blank: a sentence in the language being learned with "___" where the answer goes. translate: a sentence in the learner's native language to translate into the language being learned.`,
    ),
  options: z.array(z.string()).describe("multiple_choice: 3 options (one is the answer). Others: empty array."),
  answer: z.string().describe("The correct answer: the missing word(s), or the full translation into the language being learned."),
  explanationTr: z.string().describe("Short explanation in the learner's native language of why this is the answer."),
});

export const LessonSchema = z.object({
  titleTr: z.string().describe("Short lesson title in the learner's native language."),
  explanationTr: z.string().describe("The rule explained in the learner's native language, max 200 words, short paragraphs."),
  examples: z
    .array(z.object({ en: z.string(), tr: z.string() }))
    .length(5)
    .describe("5 example sentences with translations into the learner's native language."),
  exercises: z.array(ExerciseSchema).length(10),
});

export type LessonDraft = z.infer<typeof LessonSchema>;
export type Exercise = z.infer<typeof ExerciseSchema>;

export function buildLessonPrompt(opts: {
  topic: string;
  cefrLevel: string;
  recentWords: string[];
  lang: Language;
  target: TargetPack;
  learningGoal?: string | null;
}) {
  const { topic, cefrLevel, recentWords, lang, target: t, learningGoal } = opts;
  const L = lang.name;
  const T = t.name;
  const goal = getLearningGoalMeta(learningGoal);
  const focus = t.lessonTopics[topic as keyof typeof t.lessonTopics] ?? mistakeLabel(topic, "en");
  // Konu adı arayüzdekiyle aynı olsun: Türkçe ve İngilizce arayüz adları sözlükte var, diğer dillerde model çevirir.
  const labelTr = lang.code === "tr" ? mistakeLabel(topic, "tr") : mistakeLabel(topic, "en");
  const words = recentWords.length ? recentWords.join(", ") : "(none yet)";

  const system = `You are a ${T} teacher writing a short grammar lesson for a ${L}-speaking ${goal.learnerRole} (${T} level ${cefrLevel}, goal B2).
Rules are explained in ${L.toUpperCase()}; all example and exercise sentences are in natural ${T.toUpperCase()} about ${goal.lessonDomain}.

Return ONE JSON object:
- "titleTr": short ${L} title.
- "explanationTr": the rule in simple ${L} (max 200 words). Short paragraphs; you may use lines starting with "- " for a list. Mention the most common mistake ${L} speakers make with it. No markdown headings, no bold.
- "examples": exactly 5 example sentences {"en","tr"} that clearly show the rule.
- "exercises": exactly 10 exercises, in this order: 4 "multiple_choice", 4 "fill_blank", 2 "translate". Every exercise must practise THIS topic.
  - multiple_choice: "prompt" is a ${T} sentence containing "___"; "options" has exactly 3 short choices; "answer" is exactly one of the options.
  - fill_blank: "prompt" is a ${T} sentence containing "___" and, in brackets at the end, the base verb or a hint; "answer" is only the missing word(s); "options" is [].
  - translate: "prompt" is a simple ${L} sentence; "answer" is the natural ${T} translation; "options" is [].
  - "explanationTr": one short ${L} sentence explaining the answer.
Level: ${cefrLevel} to B2.
Make every exercise UNAMBIGUOUS — exactly one answer may be correct:
${t.lesson.blankRules}
Make every blank CONSISTENT with its answer (multiple_choice and fill_blank):
  - The prompt has exactly ONE "___", and the answer goes exactly there.
  - The words of the answer must NOT also appear right before or right after the "___". Check it: put the answer into the "___" and read the whole sentence — it must be one correct sentence with no repeated word.
    WRONG: {"prompt":"The feature ___ named yesterday. (name)","answer":"was named"} → "The feature was named named yesterday."
    RIGHT: {"prompt":"The feature ___ yesterday. (name)","answer":"was named"} → "The feature was named yesterday."
  - In fill_blank the hint in brackets is the base form of what goes in the blank, and that word is NOT already written in the sentence.
  - "explanationTr" must match the answer exactly (do not explain a different answer).
Make every exercise DIFFERENT: never reuse a sentence from another exercise (not even with a different blank) and never copy an example sentence.
${scriptRule(lang, t)}
${nativeLanguageRule(lang)}${targetFieldRule(t)}

Example exercise objects:
${t.lesson.exampleExercises}

These example objects only show the format. Never copy their sentences: write NEW sentences about the topic of THIS lesson.${examplesNote(lang)}`;

  const prompt = `Topic: ${topic} — ${focus}. ${lang.code === "tr" ? `Turkish name of the topic (use it in the title): "${labelTr}".` : `Translate the topic name "${labelTr}" into ${L} for the title.`}
Try to reuse some of the learner's recent words where natural: ${words}.`;

  return { system, prompt };
}

/**
 * Ders denetçisi: çoktan seçmeli sorularda gerçekten tek doğru şık var mı, boşluk doldurmanın cevabı doğru mu?
 * Cevap anahtarı modele gösterilmez (onaylamaya meyletmesin); karşılaştırma kodda yapılır.
 */
export const LessonVerifySchema = z.object({
  items: z.array(
    z.object({
      n: z.number().describe("The exercise number."),
      fits: z
        .array(z.string())
        .describe(
          "choice: EVERY option (copied exactly) that gives a grammatically correct, natural sentence in this context. fill: the word(s) you would write in the blank.",
        ),
    }),
  ),
});

export function buildLessonVerifyPrompt(
  items: { n: number; kind: "choice" | "fill"; sentence: string; options: string[] }[],
  t: TargetPack,
) {
  const system = `You are a strict ${t.name} grammar examiner. For each exercise, decide what can correctly go into "___".
- "choice": list EVERY option that makes a grammatically correct and natural sentence in this context, even if it is not the most typical one. If two options are both correct ${t.lesson.verifyExample}, list both. Copy options exactly.
- "fill": write the word(s) you would put in the blank, using the base word in brackets.
Judge each sentence on its own. Answer with ONE JSON object: {"items":[{"n":1,"fits":["..."]}, ...]} with one item per exercise, in the same order.`;
  const prompt = items
    .map((it) =>
      it.kind === "choice"
        ? `${it.n}. [choice] ${it.sentence}\n   Options: ${it.options.join(" | ")}`
        : `${it.n}. [fill] ${it.sentence}`,
    )
    .join("\n");
  return { system, prompt };
}

/** Sorunlu tek bir alıştırmanın yerine yenisini yazdır (8B model bütün dersi verince olduğu gibi kopyalıyor). */
export function buildExerciseFixPrompt(opts: {
  lessonSystem: string;
  lessonPrompt: string;
  kind: Exercise["kind"];
  problem: string;
  avoid: string[];
}) {
  const system = `${opts.lessonSystem}

Now you are NOT writing a whole lesson. Write exactly ONE new exercise object of kind "${opts.kind}" for the same topic, following every rule above for this kind.
Answer with ONE JSON object: {"kind","prompt","options","answer","explanationTr"}.`;
  const prompt = `${opts.lessonPrompt}

A previous exercise was rejected: ${opts.problem}
Write a NEW "${opts.kind}" exercise with a completely new sentence. Do not use any of these sentences:
${opts.avoid.map((a) => `- ${a}`).join("\n")}`;
  return { system, prompt };
}

/**
 * Birebir eşleşmeyen cevabı değerlendirme: model öğrencinin cümlesini en az değişiklikle düzeltir;
 * doğru/yanlış kararı kodda verilir (düzeltilmiş cümle öğrencininkiyle aynıysa doğru).
 * Böylece küçük model "aslında doğru sayılır" diye gevşek davranamaz.
 */
export const AnswerCheckSchema = z.object({
  corrected: z
    .string()
    .describe("The learner's full sentence with only real errors fixed. If it is already correct, copy it EXACTLY."),
  explanationTr: z
    .string()
    .describe("Max 20 words, in the learner's native language. If you changed something: what was wrong. If not: why this answer is also correct."),
});

export function buildAnswerCheckPrompt(opts: {
  kind: "multiple_choice" | "fill_blank" | "translate";
  exercise: string;
  reference: string;
  learnerSentence: string;
  topic: string;
  lang: Language;
  target: TargetPack;
}) {
  const L = opts.lang.name;
  const t = opts.target;
  const task =
    opts.kind === "translate"
      ? `translate the ${L} sentence into ${t.name}`
      : `fill the gap (___) in the ${t.name} sentence; a hint in brackets gives the base word`;
  return {
    system: `You check a ${L}-speaking learner's answer in a grammar lesson about ${mistakeLabel(opts.topic, "en")}. The task was to ${task}.
The reference answer is only ONE possible answer. Look at the learner's full sentence:
- If it is grammatically correct, natural, and fits the meaning and the time words of the exercise, copy it EXACTLY into "corrected" (different words, contractions or word order are fine).
- Otherwise write the minimally corrected sentence into "corrected": add missing words, fix wrong forms, fix the meaning if it does not match the ${L} sentence.
Ignore capitalization and final punctuation. explanationTr: max 20 words, in ${L}.

${t.lesson.answerCheckExamples}${examplesNote(opts.lang)}`,
    prompt: `Exercise: ${opts.exercise}
Reference answer: ${opts.reference}
Learner's full sentence: ${opts.learnerSentence}`,
  };
}

/**
 * Yanlış cevaba kişisel geri bildirim. Hangi kelimenin fazla/eksik olduğu kodda hesaplanıp verilir;
 * model yalnızca bunu öğrencinin kelimeleriyle ve kuralla açıklar (8B model farkı kendisi uydurmasın).
 */
export const AnswerFeedbackSchema = z.object({
  feedbackTr: z
    .string()
    .describe("1-2 short sentences in the learner's native language (max 40 words) about the learner's OWN answer, speaking to them directly and informally."),
});

export function buildAnswerFeedbackPrompt(opts: {
  exercise: string;
  learnerAnswer: string;
  correctAnswer: string;
  same: string[];
  wrongForm: [string, string][];
  extra: string[];
  missing: string[];
  ruleTr: string;
  topic: string;
  lang: Language;
  target: TargetPack;
}) {
  const L = opts.lang.name;
  const t = opts.target;
  const system = `You are a kind ${t.name} teacher. A ${L}-speaking learner gave a WRONG answer in a grammar exercise about ${mistakeLabel(opts.topic, "en")}.
Write "feedbackTr": 1-2 short sentences in ${L} (max 40 words), speaking directly and informally to the learner, about THEIR answer:
- Quote words with ONE pair of single quotes, like 'word'.
- Only if "Correct parts" is not (none), start by saying those words are right (e.g. in Turkish "'...' doğru, ama ..."). Never call any other word correct.
- Then say exactly what is wrong — the "Wrong form", "Extra" and "Missing" lines tell you — and WHY, using the time words or other clues in the sentence and the grammar rule.
- If useful, say what the learner's version would mean instead.
- Do not invent other differences. Do not just repeat the rule.

${t.lesson.feedbackExamples}${examplesNote(opts.lang)}`;
  const list = (xs: string[]) => (xs.length ? xs.join(", ") : "(none)");
  const prompt = `Exercise: "${opts.exercise}"
Learner: "${opts.learnerAnswer}"
Correct: "${opts.correctAnswer}"
Correct parts: ${list(opts.same)}
Wrong form: ${opts.wrongForm.length ? opts.wrongForm.map(([x, y]) => `${x} → ${y}`).join(", ") : "(none)"}
Extra: ${list(opts.extra)}
Missing: ${list(opts.missing)}
Rule (${L}): ${opts.ruleTr}`;
  return { system, prompt };
}
