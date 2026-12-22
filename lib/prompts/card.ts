import { z } from "zod";

import type { Language } from "@/lib/languages";
import { examplesNote, nativeLanguageRule } from "@/lib/prompts/lang";
import { targetFieldRule, type TargetPack } from "@/lib/prompts/target";
import { getLearningGoalMeta } from "@/lib/learning-goal";

const EMOJI_RULE =
  "A single emoji ONLY if it is a direct, exact visual match for the word itself (e.g. printer -> 🖨️, apple -> 🍎, dog -> 🐶). NEVER substitute a related or similar object (e.g. NEVER use chair 🪑 for desk, NEVER use phone for laptop). Return empty string \"\" if abstract or no exact emoji exists.";
const EXAMPLE_TR_RULE =
  "The example sentence translated into natural, everyday language in the learner's native language (a full sentence, not word by word).";

/** Kart üretici (PLAN.md "Yapay zekâ promptları" 4): kelime/ifade → ana dilde anlam + örnek cümle (+ çevirisi). */
export const CardSchema = z.object({
  front: z.string().describe("The word or phrase in its dictionary/base form, in the language being learned."),
  back: z.string().describe("Short meaning in the learner's native language (1-4 words, or 2-3 meanings separated by commas)."),
  example: z.string().describe("One natural example sentence using it, in the language being learned."),
  exampleTr: z.string().describe(EXAMPLE_TR_RULE),
  emoji: z.string().describe(EMOJI_RULE),
});

export type CardDraft = z.infer<typeof CardSchema>;

/** Eski kartları tamamlamak için: emoji + örnek cümlenin çevirisi ("Yazarak çalış" modu). */
export const EnrichSchema = z.object({
  emoji: z.string().describe(EMOJI_RULE),
  exampleTr: z.string().describe(EXAMPLE_TR_RULE),
});

export function buildEnrichPrompt(card: { front: string; back: string; example: string }, lang: Language, t: TargetPack) {
  const L = lang.name;
  return {
    system: `You complete a ${t.name} vocabulary flashcard for a ${L}-speaking learner.
Answer with ONE JSON object: {"emoji": "...", "exampleTr": "..."}.
- "emoji": ${EMOJI_RULE}
  A wrong picture teaches the wrong meaning, so answer "" when in doubt. Never use more than one emoji.
- "exampleTr": the example sentence translated into natural ${L}, keeping the card's meaning of the word. Empty string if there is no example sentence.

Examples:
${t.card.enrichExamples}
${nativeLanguageRule(lang)}${examplesNote(lang)}${targetFieldRule(t)}`,
    prompt: `Word: "${card.front}" (${card.back})${card.example ? `\nExample: "${card.example}"` : "\nExample: (none)"}`,
  };
}

export function buildCardPrompt(
  word: string,
  cefrLevel: string,
  lang: Language,
  t: TargetPack,
  learningGoal?: string | null,
) {
  const L = lang.name;
  const T = t.name;
  const goal = getLearningGoalMeta(learningGoal);
  return {
    system: `You create vocabulary flashcards for a ${L}-speaking ${goal.learnerRole} learning ${T} (level ${cefrLevel}, goal B2).
Answer with ONE JSON object:
- "front": the word or phrase in ${T}, in its ${t.card.baseForm}. Fix obvious typos and missing accents. If the learner typed a ${L}${t.code === "en" ? "" : " (or English)"} word, put its most common ${T} equivalent here.
- "back": its short, natural ${L} meaning. If it has 2-3 common meanings, list them separated by commas.
- "example": one natural ${T} sentence using it, at ${cefrLevel}-B2 level, preferably about ${goal.cardDomain}. It must contain the word itself.
- "exampleTr": the example sentence translated into natural ${L} (a full sentence, not word by word).
- "emoji": ${EMOJI_RULE}
  A wrong picture teaches the wrong meaning, so leave it empty when in doubt. Never use more than one emoji.

${t.card.examples}
${nativeLanguageRule(lang)}${examplesNote(lang)}${targetFieldRule(t)}`,
    prompt: `Word or phrase: "${word}"`,
  };
}
