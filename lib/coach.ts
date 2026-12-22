import "server-only";
import { callAI, callAITracked, type ChatTurn } from "@/lib/ai";
import { addLabel, removeLabel } from "@/lib/ai-log";
import type { ChatMessage, ConversationDTO, TurnFeedback } from "@/lib/coach-types";
import { db } from "@/lib/db";
import { getProfile, getProfileId } from "@/lib/profile";
import { getWeakTopics } from "@/lib/learning";
import { buildCoachSystemPrompt, coachResponseSchema, type CoachResponse } from "@/lib/prompts/coach";
import { targetPack } from "@/lib/prompts/target";
import { scenarioOpener } from "@/lib/scenario-openers";
import { buildHintSystemPrompt, HintSchema } from "@/lib/prompts/hint";
import { getScenario } from "@/lib/scenarios";
import { getLanguage } from "@/lib/languages";
import { UserError } from "@/lib/user-error";

/** Modele gönderilecek en fazla geçmiş mesaj (hız ve maliyeti dengede tutmak için). */
const MAX_HISTORY = 16;

export function toDTO(c: { id: number; scenario: string; messages: string; createdAt: Date }): ConversationDTO {
  return {
    id: c.id,
    scenario: c.scenario,
    messages: JSON.parse(c.messages) as ChatMessage[],
    createdAt: c.createdAt.toISOString(),
  };
}

export async function startConversation(scenarioId: string) {
  const scenario = getScenario(scenarioId);
  if (!scenario) throw new Error(`Bilinmeyen senaryo: ${scenarioId}`);
  const profile = await getProfile();
  const messages: ChatMessage[] = [{ role: "assistant", content: scenarioOpener(scenario, profile.targetLanguage) }];
  const conversation = await db.conversation.create({
    data: { profileId: profile.id, scenario: scenario.id, messages: JSON.stringify(messages) },
  });
  return toDTO(conversation);
}

/** Sohbet oturumunu sil. */
export async function deleteConversation(id: number) {
  await db.conversation.deleteMany({ where: { id, profileId: await getProfileId() } });
}

/** Kullanıcı mesajını koça gönderir, cevabı ve düzeltmeleri kaydeder. */
export async function sendMessage(conversationId: number, text: string) {
  const conversation = await db.conversation.findUniqueOrThrow({
    where: { id: conversationId, profileId: await getProfileId() },
  });
  const scenario = getScenario(conversation.scenario);
  if (!scenario) throw new Error(`Bilinmeyen senaryo: ${conversation.scenario}`);

  const messages = JSON.parse(conversation.messages) as ChatMessage[];
  const [profile, weakTopics] = await Promise.all([getProfile(), getWeakTopics(3)]);
  const target = targetPack(profile.targetLanguage);
  const CoachResponseSchema = coachResponseSchema(target);

  const options = {
    model: "smart" as const,
    effort: "low" as const, // sohbet hızlı olsun
    maxTokens: 1400,
    system: buildCoachSystemPrompt({
      scenario,
      cefrLevel: profile.cefrLevel,
      weakTopics,
      lang: getLanguage(profile.nativeLanguage),
      target,
      learningGoal: profile.learningGoal,
    }),
    history: toHistory(messages),
    task: "coach.reply" as const,
  };
  let { data: result, callId } = await callAITracked(text, CoachResponseSchema, options);

  // Küçük modeller bazen önceki cevabını kelimesi kelimesine tekrarlıyor: bir kez daha dene.
  // Örneklerdeki cevaplar da sayılır: küçük modeller prompt'taki örnek cevabı olduğu gibi kopyalayabiliyor.
  const exampleReplies = [...target.coach.examples.matchAll(/"reply":"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  const said = new Set(
    [...messages.filter((m) => m.role === "assistant").map((m) => m.content), ...exampleReplies].map(normalize),
  );
  if (said.has(normalize(result.reply))) {
    const retry = await callAITracked(text, CoachResponseSchema, {
      ...options,
      system: `${options.system}

IMPORTANT: Your previous attempt repeated an earlier reply word for word. Write a NEW reply that responds to what the learner just said.`,
    });
    const fixed = !said.has(normalize(retry.data.reply));
    // Tekrarlayan cevap kötü örnek; yeni cevap aynı girdinin daha iyi karşılığı.
    await addLabel(callId, {
      verdict: "bad",
      source: "rule",
      reason: "repeated_reply",
      ...(fixed ? { corrected: retry.data } : {}),
    });
    if (fixed) ({ data: result, callId } = retry);
    else await addLabel(retry.callId, { verdict: "bad", source: "rule", reason: "repeated_reply" });
  }

  // Aynı düzeltme iki kez gelebiliyor (küçük modeller): bir kez göster, bir kez kaydet
  const seen = new Set<string>();
  result = {
    ...result,
    corrections: result.corrections.filter((c) => {
      const key = `${normalize(c.original)}|${normalize(c.corrected)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  };

  return saveCoachTurn(conversation.id, messages, text, result, callId);
}

/** Öğrenci takıldığında: koçun son mesajının Türkçesi ve 3 örnek cevap. Kaydedilmez. */
export async function getHint(conversationId: number) {
  const conversation = await db.conversation.findUniqueOrThrow({
    where: { id: conversationId, profileId: await getProfileId() },
  });
  const scenario = getScenario(conversation.scenario);
  if (!scenario) throw new Error(`Bilinmeyen senaryo: ${conversation.scenario}`);

  const messages = JSON.parse(conversation.messages) as ChatMessage[];
  const last = messages.at(-1);
  if (last?.role !== "assistant") throw new UserError("hintNeedsQuestion");

  const profile = await getProfile();
  const transcript = messages
    .slice(-10)
    .map((m) => `${m.role === "assistant" ? "Partner" : "Learner"}: ${m.content}`)
    .join("\n");

  return callAI(
    `Conversation so far:\n${transcript}\n\nThe partner's LAST message is: "${last.content}"\nI am stuck. Help me answer it.`,
    HintSchema,
    {
      model: "fast",
      maxTokens: 1500,
      task: "coach.hint",
      system: buildHintSystemPrompt({
        scenario,
        cefrLevel: profile.cefrLevel,
        lang: getLanguage(profile.nativeLanguage),
        target: targetPack(profile.targetLanguage),
      }),
    },
  );
}

/**
 * Bir koç turunu kalıcı hale getirir: hatalar → Mistake, yeni kelimeler → Card,
 * mesajlar → Conversation.messages. Model çağrısından ayrı tutuldu ki test edilebilsin.
 */
export async function saveCoachTurn(
  conversationId: number,
  messages: ChatMessage[],
  userText: string,
  result: CoachResponse,
  callId?: number | null,
) {
  const profileId = await getProfileId();
  // Küçük modeller bazen değişiklik içermeyen "düzeltme" döndürür; bunları at.
  const realCorrections = result.corrections.filter((c) => normalize(c.original) !== normalize(c.corrected));
  if (realCorrections.length < result.corrections.length) {
    await addLabel(callId, {
      verdict: "bad",
      source: "rule",
      reason: "noop_correction",
      corrected: { ...result, corrections: realCorrections },
    });
  }

  const corrections = await Promise.all(
    realCorrections.map(async (c) => {
      const mistake = await db.mistake.create({
        data: {
          profileId,
          original: c.original,
          corrected: c.corrected,
          type: c.type,
          explanationTr: c.explanationTr,
          source: "speaking",
          conversationId,
          aiCallId: callId ?? null,
        },
      });
      return { mistakeId: mistake.id, ...c };
    }),
  );

  const newWords = [];
  for (const w of result.newWords) {
    const front = w.word.trim();
    if (!front) continue;
    const existing = await db.card.findUnique({ where: { profileId_front: { profileId, front } } });
    if (!existing) {
      await db.card.create({
        data: { profileId, front, back: w.meaningTr, example: w.example, source: "speaking" },
      });
    }
    newWords.push({ ...w, word: front, added: !existing });
  }

  const feedback: TurnFeedback = {
    usedNativeLanguage: result.learnerUsedNativeLanguage,
    corrections,
    betterVersion: result.betterVersion,
    newWords,
  };
  const updated: ChatMessage[] = [
    ...messages,
    { role: "user", content: userText, feedback },
    { role: "assistant", content: result.reply, ...(callId ? { callId } : {}) },
  ];

  const saved = await db.conversation.update({
    where: { id: conversationId, profileId },
    data: { messages: JSON.stringify(updated) },
  });
  return toDTO(saved);
}

/** Karşılaştırma için: küçük harf, noktalama ve fazla boşluk olmadan. */
function normalize(t: string) {
  return t.toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, "").replace(/\s+/g, " ").trim();
}

/** Kayıtlı sohbeti model mesaj geçmişine çevirir (yalnızca metin; geri bildirim gönderilmez). */
function toHistory(messages: ChatMessage[]): ChatTurn[] {
  let history: ChatTurn[] = messages.map((m) => ({ role: m.role, content: m.content }));
  if (history.length > MAX_HISTORY) history = history.slice(-MAX_HISTORY);
  // Geçmiş bir kullanıcı mesajıyla başlamalı: koçun açılış cümlesini bağlam olarak ekle.
  if (history[0]?.role === "assistant") {
    history = [{ role: "user", content: "(The conversation starts.)" }, ...history];
  }
  return history;
}

/** "Bu düzeltme yanlış" — işaretlenen hata zayıf konu puanına sayılmaz. */
export async function setMistakeFlag(mistakeId: number, flaggedWrong: boolean) {
  const profileId = await getProfileId();
  const mistake = await db.mistake.update({ where: { id: mistakeId, profileId }, data: { flaggedWrong } });

  // Eğitim verisi: bu düzeltmeyi üreten çağrı kullanıcıya göre hatalı.
  const reason = `correction_flagged:${mistakeId}`;
  if (flaggedWrong) await addLabel(mistake.aiCallId, { verdict: "bad", source: "user", reason });
  else await removeLabel(mistake.aiCallId, "user", reason);

  // Sohbet kaydındaki kopyayı da güncelle ki ekran yenilenince durum korunsun.
  if (mistake.conversationId) {
    const c = await db.conversation.findUnique({ where: { id: mistake.conversationId, profileId } });
    if (c) {
      const messages = (JSON.parse(c.messages) as ChatMessage[]).map((m) =>
        m.role === "user" && m.feedback
          ? {
              ...m,
              feedback: {
                ...m.feedback,
                corrections: m.feedback.corrections.map((x) =>
                  x.mistakeId === mistakeId ? { ...x, flaggedWrong } : x,
                ),
              },
            }
          : m,
      );
      await db.conversation.update({ where: { id: c.id }, data: { messages: JSON.stringify(messages) } });
    }
  }
  return mistake;
}

/** Koç cevabına 👍/👎 (null: kaldır). Cevabı üreten çağrıya kullanıcı etiketi olarak yazılır. */
export async function rateReply(conversationId: number, index: number, rating: "good" | "bad" | null) {
  const c = await db.conversation.findUniqueOrThrow({ where: { id: conversationId, profileId: await getProfileId() } });
  const messages = JSON.parse(c.messages) as ChatMessage[];
  const target = messages[index];
  if (target?.role !== "assistant" || !target.callId) throw new UserError("notRateable");

  if (rating) await addLabel(target.callId, { verdict: rating, source: "user", reason: "rating" });
  else await removeLabel(target.callId, "user", "rating");

  messages[index] = { role: "assistant", content: target.content, callId: target.callId, ...(rating ? { rating } : {}) };
  const saved = await db.conversation.update({ where: { id: c.id }, data: { messages: JSON.stringify(messages) } });
  return toDTO(saved);
}
