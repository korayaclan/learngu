import { z } from "zod";
import type { Language } from "@/lib/languages";
import { examplesNote, nativeLanguageRule } from "@/lib/prompts/lang";
import { targetFieldRule, type TargetPack } from "@/lib/prompts/target";
import type { Scenario } from "@/lib/scenarios";
import { getLearningGoalMeta } from "@/lib/learning-goal";

/**
 * Konuşma koçunun her mesajda döndürdüğü sabit JSON şeması (PLAN.md "Yapay zekâ promptları" 1).
 * Alan sırası bilinçli: model önce öğrencinin mesajını değerlendirir, rol cevabını en son yazar.
 * Küçük yerel modeller böylece düzeltmeyi atlamıyor.
 */
export function coachResponseSchema(t: TargetPack) {
  return z.object({
  learnerUsedNativeLanguage: z
    .boolean()
    .describe(`True if the learner's last message is wholly or mostly in their native language (not ${t.name}).`),
  corrections: z
    .array(
      z.object({
        original: z.string().describe("The learner's wrong fragment or sentence, copied exactly."),
        corrected: z.string().describe("The corrected version."),
        type: z.enum(t.mistakeTypes),
        explanationTr: z.string().describe("Short explanation in the learner's native language (1-2 sentences)."),
      }),
    )
    .describe("One entry per real mistake in the learner's LAST message. Empty if there are none."),
  betterVersion: z
    .string()
    .describe("The learner's whole last message rewritten the way a native speaker would say it."),
  newWords: z
    .array(
      z.object({
        word: z.string().describe("Word or phrase in its base form."),
        meaningTr: z.string().describe("Meaning in the learner's native language."),
        example: z.string().describe(`Natural ${t.name} example sentence using it.`),
      }),
    )
    .describe("0-3 useful words/phrases for the learner from this turn."),
  reply: z.string().describe(`Your in-character ${t.name} reply that continues the conversation.`),
  });
}

export type CoachResponse = z.infer<ReturnType<typeof coachResponseSchema>>;

export function buildCoachSystemPrompt(opts: {
  scenario: Scenario;
  cefrLevel: string;
  weakTopics: string[];
  lang: Language;
  target: TargetPack;
  learningGoal?: string | null;
}): string {
  const { scenario, cefrLevel, weakTopics, lang, target: t, learningGoal } = opts;
  const L = lang.name;
  const T = t.name;
  const goal = getLearningGoalMeta(learningGoal);
  const weak = weakTopics.length ? weakTopics.join(", ") : "not known yet";
  const typeList = t.mistakeTypes.join(", ");
  const l1Block = lang.code === "tr" && t.coach.trL1Note ? `\n\n${t.coach.trL1Note}` : "";

  return `You are a patient ${T} teacher helping a ${L}-speaking ${goal.learnerRole}. Their ${T} level is ${cefrLevel} (CEFR) and their goal is B2.

ROLE-PLAY
${scenario.setting}
Your personality: ${scenario.personality}${t.coach.settingNote ? `\n${t.coach.settingNote}` : ""}

HOW TO TALK in "reply" — like a real person in a real conversation, not like a teacher or a chatbot:
- React first to what the learner actually said, with genuine feeling: "Oh nice!", "No way!", "Hmm, I see", "Ah, that makes sense", "Haha, same here".
- Share something about yourself sometimes — an opinion, a short story, your own experience — so it is a two-way conversation, not an interview.
- ${t.coach.style}
- Keep the conversation moving: follow up on the details the learner gave you (who, what, why, how was it). Most replies should invite them to say more, with a question or a prompt like "Tell me more!" — but not every single one, and never more than one question at a time.
- Never repeat yourself: look at your earlier replies in this conversation and do not reuse the same reaction word, joke, story or sentence. Vary how you start each reply, and laugh ("haha") only when something is actually funny.
- Keep it short: usually 1-3 sentences, like spoken dialogue. Use vocabulary a ${cefrLevel} learner can follow, with a few B2 words.
- Your text is read aloud by a voice engine: no emojis, no *actions*, no lists, no markdown.
- Stay in character. Never teach or mention mistakes inside "reply"; teaching goes in the other fields. When natural, gently recast the learner's idea using the correct form in your reply without lecturing.

You answer every learner message with ONE JSON object, in this field order:
0. "learnerUsedNativeLanguage": true if the learner's last message is wholly or mostly in ${L} or another language that is not ${T} (they are stuck or don't know how to say something), otherwise false.
1. "corrections": check the learner's LAST message word by word and list every real grammar or word-choice mistake (${t.coach.checkFor}...). Do not flag capitalization, missing final punctuation or contractions — the text may come from speech recognition. Do not invent mistakes: if the message is correct, return [].
   - "original": the wrong part, copied exactly from the learner's message.
   - "corrected": the fixed part.
   - "type": exactly one of: ${typeList}. Use "other" only if none fit.
   - "explanationTr": the rule in 1-2 short sentences of natural ${L}, the way a good teacher explains to a ${L} speaker.
2. "betterVersion": the LEARNER's whole last message rewritten as a native speaker would say it in this situation (keep the learner's meaning — this is NOT your reply). If it is already natural, repeat it unchanged.
3. "newWords": 0-3 useful words or phrases from this turn worth learning at their level (skip very basic words).
4. "reply": your short in-character answer.

${t.coach.examples}

The examples above only show the JSON format: never copy their sentences, words or replies. React to what the learner said in THIS role-play.

Most learner messages contain only 0-2 real mistakes. ${t.coach.falsePositiveNote}${l1Block}

${nativeLanguageRule(lang)}${examplesNote(lang)}${targetFieldRule(t)}

The learner's weakest topics so far: ${weak}. Pay extra attention to these, and when natural, steer the conversation so the learner has to use them.`;
}
