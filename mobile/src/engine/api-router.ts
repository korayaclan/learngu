import { z } from "zod";
import { callAITracked, getProvider, testAIConnection } from "./ai";
import { errorResponse, userError } from "./api-error";
import {
  CancelledTaskError,
  completeBgTask,
  failBgTask,
  isBgTaskCancelled,
  startBgTask,
} from "./bg-tasks";
import { createEmptyCard } from "ts-fsrs";
import { db } from "./db";
import { getLearningGoalMeta, normalizeLearningGoal } from "@/lib/learning-goal";
import { STARTER_DECKS } from "../data/starter-decks";
import { cardsToTsv, isMistakeDue, nextMistakeReview, parseTsvCards } from "./study-helpers";
import {
  getActiveProfile,
  getProfile,
  getProfileId,
  listProfileDTOs,
  parseProfileInput,
  selectProfile,
  deleteProfile,
  type ProfileInput,
} from "./profile";
import {
  anthropicKeySetting,
  clearAISettings,
  MOBILE_AI_PRESETS,
  needsSetup,
  openAISettings,
  readSettings,
  writeSettings,
  type MobileOpenAIPreset,
} from "./settings";

import { addLabel, removeLabel } from "@/lib/ai-log";
import { BLOCK_KEYS, type BlockKey } from "@/lib/blocks";
import { addCard, deleteCard, enrichCards, getQueue, listCards, requeueCards, reviewCard, updateCard } from "@/lib/cards";
import { deleteConversation, getHint, rateReply, sendMessage, setMistakeFlag, startConversation, toDTO as convToDTO } from "@/lib/coach";
import { getLanguage, guessLanguage, isLanguageCode } from "@/lib/languages";
import { answerExercise, createLesson, deleteLesson, flagExercise, getLesson, getLessonState } from "@/lib/lesson";
import { buildTest, getPlacementState, submitPlacement } from "@/lib/placement";
import type { PlacementSubmitDTO } from "@/lib/placement-types";
import { looksTurkish } from "@/lib/prompts/lang";
import { targetPack } from "@/lib/prompts/target";
import { buildTranslatePrompt, locateSelection, TranslateSchema } from "@/lib/prompts/translate";
import { addReadingWord, answerReading, createReading, deleteReading, flagReadingQuestion, getReading, getReadingState, revealReading } from "@/lib/reading";
import { addStudyMinutes } from "@/lib/study";
import { getTargetLanguage } from "@/lib/target-languages";
import { UserError } from "@/lib/user-error";

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

async function readBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

async function mobileSetupState() {
  const profile = await getActiveProfile();
  const apiCfg = openAISettings();
  const s = readSettings();
  const navLang = typeof navigator !== "undefined" ? navigator.language : "tr";
  return {
    needsSetup: needsSetup(),
    provider: getProvider(),
    api: {
      preset: apiCfg.preset,
      baseUrl: apiCfg.baseUrl,
      model: apiCfg.model,
      hasKey: Boolean(apiCfg.key),
    },
    hasAnthropicKey: Boolean(anthropicKeySetting()),
    anthropicModel: s.anthropicModelSmart || "claude-sonnet-5-5",
    nativeLanguage: profile?.nativeLanguage ?? null,
    guessedLanguage: guessLanguage(navLang) ?? "tr",
  };
}

const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
const RATEABLE_TASKS = new Set(["selection.translate"]);

/**
 * Tüm `/api/*` isteklerini cihaz içinde çalışan Learngu motoruna yönlendirir.
 * Upstream client bileşenleri (CardsClient, LessonClient, ReadClient, SpeakClient, PlacementClient,
 * ProfilesClient, SelectionSpeaker vb.) hiçbir değişiklik olmadan aynı URL'leri çağırır.
 */
export async function handleLocalApi(urlInput: string, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const url = new URL(urlInput, "https://learngu.local");
  const p = url.pathname;

  try {
    // ── Health ──
    if (p === "/api/health" && method === "GET") {
      const profile = await getActiveProfile();
      const where = { profileId: profile?.id ?? -1 };
      const [cards, mistakes, profiles] = await Promise.all([
        db.card.count({ where }),
        db.mistake.count({ where }),
        db.profile.count(),
      ]);
      return json({
        ok: true,
        db: { profiles, cefrLevel: profile?.cefrLevel ?? null, cards, mistakes },
        aiProvider: getProvider(),
        anthropicKeySet: Boolean(anthropicKeySetting()),
      });
    }

    // ── Setup ──
    if (p === "/api/setup") {
      if (method === "GET") return json(await mobileSetupState());
      if (method === "POST") {
        const body = await readBody(init);
        const action = String(body.action ?? "");
        if (action === "language") {
          if (!isLanguageCode(body.code)) return json({ error: "Unknown language" }, 400);
          await db.profile.update({ where: { id: await getProfileId() }, data: { nativeLanguage: body.code } });
          window.dispatchEvent(new Event("learngu:profile-changed"));
        } else if (action === "anthropic") {
          const incomingKey = String(body.key ?? "").trim();
          const key = incomingKey || anthropicKeySetting() || "";
          const model = String(body.model ?? "").trim() || "claude-sonnet-5-5";
          if (!key) return json({ error: "API anahtarı gerekli" }, 400);
          writeSettings({
            provider: "anthropic",
            anthropicKey: key,
            anthropicModelSmart: model,
            anthropicModelFast: model === "claude-sonnet-5-5" ? "claude-haiku-5-5" : model,
          });
          window.dispatchEvent(new Event("learngu:settings-changed"));
        } else if (action === "openai") {
          const preset = (String(body.preset ?? "gemini") in MOBILE_AI_PRESETS
            ? String(body.preset)
            : "custom") as MobileOpenAIPreset;
          const presetDef = MOBILE_AI_PRESETS[preset];
          const baseUrl = preset === "custom" ? String(body.baseUrl ?? "").trim() : presetDef.baseUrl;
          const model = String(body.model ?? "").trim() || presetDef.model;
          const incomingKey = String(body.key ?? "").trim();
          const currentKey = openAISettings().key;
          if (!baseUrl || !model) return json({ error: "Adres ve model gerekli" }, 400);
          writeSettings({
            provider: "openai",
            openaiPreset: preset,
            openaiBaseUrl: baseUrl,
            openaiModel: model,
            ...(incomingKey ? { openaiKey: incomingKey } : currentKey ? {} : { openaiKey: "" }),
          });
          window.dispatchEvent(new Event("learngu:settings-changed"));
        } else if (action === "clear") {
          clearAISettings();
          window.dispatchEvent(new Event("learngu:settings-changed"));
        } else if (action === "test") {
          return json(await testAIConnection());
        } else {
          return json({ error: "Unknown action" }, 400);
        }
        return json(await mobileSetupState());
      }
    }

    // ── Profiles ──
    if (p === "/api/profiles" && method === "GET") {
      return json(await listProfileDTOs());
    }
    if (p === "/api/profiles" && method === "POST") {
      const body = (await readBody(init)) as ProfileInput;
      const data = parseProfileInput(body, { partial: false });
      const created = await db.profile.create({ data: { ...data, name: data.name! } });
      await selectProfile(created.id);
      return json({ id: created.id }, 201);
    }
    if (p === "/api/profiles/select" && method === "POST") {
      const body = await readBody(init);
      await selectProfile(Number(body.id));
      return json({ ok: true });
    }
    let m = p.match(/^\/api\/profiles\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (method === "PATCH") {
        const body = (await readBody(init)) as ProfileInput;
        const data = parseProfileInput(body, { partial: true });
        const current = await db.profile.findUniqueOrThrow({ where: { id } });
        const native = data.nativeLanguage ?? current.nativeLanguage;
        const target = data.targetLanguage ?? current.targetLanguage;
        if (native === target) throw new UserError("profileSameLanguage");
        await db.profile.update({ where: { id }, data });
        window.dispatchEvent(new Event("learngu:profile-changed"));
        return json({ ok: true });
      }
      if (method === "DELETE") {
        await deleteProfile(id);
        return json({ ok: true });
      }
    }

    // ── Cards ──
    if (p === "/api/cards" && method === "GET") {
      return json(await getQueue());
    }
    if (p === "/api/cards" && method === "POST") {
      const body = await readBody(init);
      const clean = typeof body.word === "string" ? body.word.trim() : "";
      if (!clean) return userError("emptyWord");
      if (clean.length > 160) return userError("wordTooLong");
      // Açık anlam (ör. Hata Defteri) veya "kelime = anlam" biçimi verildiyse API olmadan ekle
      const explicitBack = typeof body.back === "string" ? body.back.trim() : "";
      if (explicitBack) {
        const example = typeof body.example === "string" ? body.example.trim() : "";
        const source = typeof body.source === "string" && body.source.trim() ? body.source.trim() : "manual";
        const { card, created } = await addCard(clean, { back: explicitBack, example, source });
        return json({ id: card.id, front: card.front, back: card.back, example: card.example, created });
      }
      const eqIdx = clean.indexOf("=");
      if (eqIdx > 0 && eqIdx < clean.length - 1) {
        const front = clean.slice(0, eqIdx).trim();
        const back = clean.slice(eqIdx + 1).trim();
        if (front && back) {
          const { card, created } = await addCard(front, { back, source: "manual" });
          return json({ id: card.id, front: card.front, back: card.back, example: card.example, created });
        }
      }
      const taskId = startBgTask({
        kind: "card",
        labelTr: `"${clean}" kartı hazırlanıyor…`,
        labelEn: `Preparing card "${clean}"…`,
        doneTr: `"${clean}" kartı eklendi`,
        doneEn: `Added "${clean}"`,
        href: "/cards",
      });
      try {
        const { card, created } = await addCard(clean);
        if (isBgTaskCancelled(taskId)) {
          if (created) await db.card.delete({ where: { id: card.id } }).catch(() => {});
          throw new CancelledTaskError();
        }
        completeBgTask(taskId, {
          doneTr: created ? `"${card.front}" kartı eklendi!` : `"${card.front}" zaten ekli`,
          doneEn: created ? `Added "${card.front}"!` : `"${card.front}" already exists`,
        });
        return json({ id: card.id, front: card.front, back: card.back, example: card.example, created });
      } catch (err) {
        if (err instanceof CancelledTaskError || isBgTaskCancelled(taskId)) {
          return json({ error: "İşlem iptal edildi.", cancelled: true }, 499);
        }
        failBgTask(taskId, err instanceof Error ? err.message : String(err));
        throw err;
      }
    }
    if (p === "/api/cards/starter" && method === "GET") {
      const profileId = await getProfileId();
      const existing = await db.card.findMany({
        where: { profileId },
        select: { front: true },
      });
      const existingSet = new Set(existing.map((c) => c.front.toLowerCase()));
      return json({
        decks: STARTER_DECKS.map((d) => {
          const installedCount = d.cards.filter((c) => existingSet.has(c.front.toLowerCase())).length;
          return {
            id: d.id,
            icon: d.icon,
            titleTr: d.titleTr,
            titleEn: d.titleEn,
            descTr: d.descTr,
            descEn: d.descEn,
            total: d.cards.length,
            installed: installedCount,
          };
        }),
      });
    }
    if (p === "/api/cards/starter" && method === "POST") {
      const body = await readBody(init);
      const deckId = typeof body.deckId === "string" ? body.deckId : "";
      const deck = STARTER_DECKS.find((d) => d.id === deckId);
      if (!deck) return json({ error: "Deste bulunamadı." }, 404);
      const profileId = await getProfileId();
      const existing = await db.card.findMany({
        where: { profileId },
        select: { front: true },
      });
      const existingSet = new Set(existing.map((c) => c.front.toLowerCase()));
      const now = new Date();
      let added = 0;
      for (const c of deck.cards) {
        if (existingSet.has(c.front.toLowerCase())) continue;
        const fresh = createEmptyCard(now);
        await db.card.create({
          data: {
            profileId,
            front: c.front,
            back: c.back,
            example: c.example,
            exampleTr: c.exampleTr,
            emoji: c.emoji,
            source: `starter:${deck.id}`,
            due: fresh.due,
            stability: fresh.stability,
            difficulty: fresh.difficulty,
            elapsedDays: 0,
            scheduledDays: fresh.scheduled_days,
            learningSteps: fresh.learning_steps,
            reps: fresh.reps,
            lapses: fresh.lapses,
            state: fresh.state,
          },
        });
        existingSet.add(c.front.toLowerCase());
        added++;
      }
      return json({ deckId: deck.id, added, total: deck.cards.length, queue: await getQueue() });
    }
    if (p === "/api/cards/list" && method === "GET") {
      return json(await listCards());
    }
    if (p === "/api/cards/enrich" && method === "POST") {
      return json({ remaining: await enrichCards(8) });
    }
    if (p === "/api/cards/requeue" && method === "POST") {
      const body = await readBody(init);
      const clean = Array.isArray(body.ids) ? body.ids.filter((v): v is number => Number.isInteger(v)).slice(0, 500) : [];
      return json({ count: clean.length ? await requeueCards(clean) : 0 });
    }
    m = p.match(/^\/api\/cards\/(\d+)\/review$/);
    if (m && method === "POST") {
      const id = Number(m[1]);
      const body = await readBody(init);
      const rating = body.rating;
      if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) {
        return json({ error: "rating 1-4" }, 400);
      }
      const typing = body.typing as { typed?: unknown } | undefined;
      const typed = typeof typing?.typed === "string" ? typing.typed : null;
      return json(await reviewCard(id, rating, new Date(), typed ? { typed } : undefined));
    }
    m = p.match(/^\/api\/cards\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (method === "DELETE") {
        await deleteCard(id);
        return json(await getQueue());
      }
      if (method === "PATCH") {
        const body = await readBody(init);
        const str = (v: unknown) => (typeof v === "string" ? v : undefined);
        await updateCard(id, { back: str(body.back), example: str(body.example), exampleTr: str(body.exampleTr) });
        return json({ ok: true });
      }
    }

    // ── Lesson ──
    if (p === "/api/lesson" && method === "GET") {
      return json(await getLessonState());
    }
    if (p === "/api/lesson" && method === "POST") {
      const body = await readBody(init);
      const taskId = startBgTask({
        kind: "lesson",
        labelTr: "Günlük ders hazırlanıyor…",
        labelEn: "Preparing daily lesson…",
        doneTr: "Günlük dersin hazır!",
        doneEn: "Your daily lesson is ready!",
        href: "/lesson",
      });
      try {
        const created = await createLesson(typeof body.topic === "string" ? body.topic : undefined);
        if (isBgTaskCancelled(taskId)) {
          await db.lesson.delete({ where: { id: created.id } }).catch(() => {});
          throw new CancelledTaskError();
        }
        completeBgTask(taskId, {
          doneTr: `Ders hazır: ${created.topicLabel}`,
          doneEn: `Lesson ready: ${created.topicLabel}`,
        });
        return json(created);
      } catch (err) {
        if (err instanceof CancelledTaskError || isBgTaskCancelled(taskId)) {
          return json({ error: "Ders hazırlama iptal edildi.", cancelled: true }, 499);
        }
        failBgTask(taskId, err instanceof Error ? err.message : String(err));
        throw err;
      }
    }
    m = p.match(/^\/api\/lesson\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (method === "GET") return json(await getLesson(id));
      if (method === "DELETE") {
        await deleteLesson(id);
        return json({ ok: true });
      }
    }
    m = p.match(/^\/api\/lesson\/(\d+)\/answer$/);
    if (m && method === "POST") {
      const id = Number(m[1]);
      const body = await readBody(init);
      if (typeof body.index !== "number" || typeof body.answer !== "string") {
        return json({ error: "index ve answer gerekli" }, 400);
      }
      if (body.answer.length > 500) return userError("answerTooLong");
      return json(await answerExercise(id, body.index, body.answer));
    }
    m = p.match(/^\/api\/lesson\/(\d+)\/flag$/);
    if (m && method === "POST") {
      const id = Number(m[1]);
      const body = await readBody(init);
      if (typeof body.index !== "number" || typeof body.flagged !== "boolean") {
        return json({ error: "index ve flagged gerekli" }, 400);
      }
      return json(await flagExercise(id, body.index, body.flagged));
    }

    // ── Read ──
    if (p === "/api/read" && method === "GET") {
      return json(await getReadingState());
    }
    if (p === "/api/read" && method === "POST") {
      const body = await readBody(init);
      const taskId = startBgTask({
        kind: "reading",
        labelTr: "Okuma metni hazırlanıyor…",
        labelEn: "Preparing reading text…",
        doneTr: "Okuma metnin hazır!",
        doneEn: "Your reading is ready!",
        href: "/read",
      });
      try {
        const created = await createReading(typeof body.topic === "string" ? body.topic : undefined);
        if (isBgTaskCancelled(taskId)) {
          await db.reading.delete({ where: { id: created.id } }).catch(() => {});
          throw new CancelledTaskError();
        }
        completeBgTask(taskId, {
          doneTr: `Metin hazır: ${created.titleEn}`,
          doneEn: `Text ready: ${created.titleEn}`,
        });
        return json(created);
      } catch (err) {
        if (err instanceof CancelledTaskError || isBgTaskCancelled(taskId)) {
          return json({ error: "Metin hazırlama iptal edildi.", cancelled: true }, 499);
        }
        failBgTask(taskId, err instanceof Error ? err.message : String(err));
        throw err;
      }
    }
    m = p.match(/^\/api\/read\/(\d+)$/);
    if (m && method === "GET") {
      return json(await getReading(Number(m[1])));
    }
    if (m && method === "DELETE") {
      await deleteReading(Number(m[1]));
      return json({ ok: true });
    }
    m = p.match(/^\/api\/read\/(\d+)\/answer$/);
    if (m && method === "POST") {
      const id = Number(m[1]);
      const body = await readBody(init);
      if (typeof body.index !== "number" || typeof body.answer !== "string" || body.answer.length > 200) {
        return json({ error: "index ve answer gerekli" }, 400);
      }
      return json(await answerReading(id, body.index, body.answer));
    }
    m = p.match(/^\/api\/read\/(\d+)\/flag$/);
    if (m && method === "POST") {
      const id = Number(m[1]);
      const body = await readBody(init);
      if (typeof body.index !== "number" || typeof body.flagged !== "boolean") {
        return json({ error: "index ve flagged gerekli" }, 400);
      }
      return json(await flagReadingQuestion(id, body.index, body.flagged));
    }
    m = p.match(/^\/api\/read\/(\d+)\/reveal$/);
    if (m && method === "POST") {
      return json(await revealReading(Number(m[1])));
    }
    m = p.match(/^\/api\/read\/(\d+)\/word$/);
    if (m && method === "POST") {
      const body = await readBody(init);
      if (typeof body.index !== "number") return json({ error: "index gerekli" }, 400);
      return json(await addReadingWord(Number(m[1]), body.index));
    }

    // ── Speak ──
    if (p === "/api/speak/conversations" && method === "GET") {
      const conversations = await db.conversation.findMany({
        where: { profileId: await getProfileId() },
        orderBy: { updatedAt: "desc" },
        take: 50,
      });
      const started = conversations
        .map(convToDTO)
        .filter((c) => c.messages.some((msg) => msg.role === "user"))
        .slice(0, 20);
      return json(started);
    }
    if (p === "/api/speak/conversations" && method === "POST") {
      const body = await readBody(init);
      if (typeof body.scenario !== "string" || !body.scenario) {
        return json({ error: "scenario gerekli" }, 400);
      }
      return json(await startConversation(body.scenario), 201);
    }
    m = p.match(/^\/api\/speak\/conversations\/(\d+)$/);
    if (m && method === "GET") {
      const conversation = await db.conversation.findUnique({
        where: { id: Number(m[1]), profileId: await getProfileId() },
      });
      if (!conversation) return userError("notFound", 404);
      return json(convToDTO(conversation));
    }
    if (m && method === "DELETE") {
      await deleteConversation(Number(m[1]));
      return json({ ok: true });
    }
    m = p.match(/^\/api\/speak\/conversations\/(\d+)\/messages$/);
    if (m && method === "POST") {
      const body = await readBody(init);
      const trimmed = typeof body.text === "string" ? body.text.trim() : "";
      if (!trimmed) return userError("emptyMessage");
      if (trimmed.length > 2000) return userError("messageTooLong");
      return json(await sendMessage(Number(m[1]), trimmed));
    }
    m = p.match(/^\/api\/speak\/conversations\/(\d+)\/hint$/);
    if (m && method === "POST") {
      return json(await getHint(Number(m[1])));
    }
    m = p.match(/^\/api\/speak\/conversations\/(\d+)\/rating$/);
    if (m && method === "POST") {
      const body = await readBody(init);
      const rating = body.rating;
      if (typeof body.index !== "number" || !(rating === "good" || rating === "bad" || rating === null)) {
        return json({ error: "index ve rating (good | bad | null) gerekli" }, 400);
      }
      return json(await rateReply(Number(m[1]), body.index, rating));
    }

    // ── Mistakes ──
    m = p.match(/^\/api\/mistakes\/(\d+)$/);
    if (m && method === "PATCH") {
      const body = await readBody(init);
      const mistake = await setMistakeFlag(Number(m[1]), Boolean(body.flaggedWrong));
      return json({ id: mistake.id, flaggedWrong: mistake.flaggedWrong });
    }

    // ── Placement ──
    if (p === "/api/placement" && method === "GET") {
      return json({ state: await getPlacementState(), test: buildTest() });
    }
    if (p === "/api/placement" && method === "POST") {
      const body = (await readBody(init)) as Partial<PlacementSubmitDTO>;
      if (!body.answers || typeof body.answers !== "object") {
        return json({ error: "answers gerekli" }, 400);
      }
      const speaking = Object.fromEntries(
        Object.entries(body.speaking ?? {}).map(([k, v]) => [k, String(v).slice(0, 3000)]),
      );
      return json(await submitPlacement({ answers: body.answers, speaking }));
    }
    if (p === "/api/placement/self" && method === "POST") {
      const body = await readBody(init);
      if (typeof body.level !== "string" || !LEVELS.includes(body.level)) throw new UserError("profileLanguage");
      await db.profile.update({
        where: { id: await getProfileId() },
        data: { cefrLevel: body.level, levelProgress: 0, placementDone: true, placementAt: new Date() },
      });
      return json({ ok: true });
    }
    if (p === "/api/placement/skip" && method === "POST") {
      await db.profile.update({ where: { id: await getProfileId() }, data: { placementDone: true } });
      return json({ ok: true });
    }

    // ── Study timer ──
    if (p === "/api/study" && method === "POST") {
      const body = await readBody(init);
      if (!BLOCK_KEYS.includes(body.block as BlockKey)) {
        return json({ error: "Geçersiz blok" }, 400);
      }
      const s = await addStudyMinutes(body.block as BlockKey, 1);
      return json({ minutes: s?.minutes ?? 0, completed: s?.completed ?? false });
    }

    // ── Translate selection ──
    if (p === "/api/translate" && method === "POST") {
      const body = await readBody(init);
      const clean = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim() : "";
      if (!clean) return userError("emptyText");
      if (clean.length > 600) return userError("selectionTooLong");

      const ctxStr = typeof body.context === "string" ? body.context.replace(/\s+/g, " ").trim() : "";
      const located = locateSelection(clean, ctxStr || clean);
      const profile = await getProfile();
      const lang = getLanguage(profile.nativeLanguage);
      const build = (retryNote?: string) =>
        buildTranslatePrompt({
          text: clean,
          ...located,
          cefrLevel: profile.cefrLevel,
          retryNote,
          lang,
          target: targetPack(profile.targetLanguage),
        });

      const first = build();
      let { data, callId } = await callAITracked(first.prompt, TranslateSchema, {
        system: first.system,
        model: "fast",
        maxTokens: 600,
        task: "selection.translate",
      });

      if (looksTurkish(lang, `${data.translationTr} ${data.noteTr}`)) {
        const retry = build(
          `Your previous answer was partly in Turkish. Write "translationTr" and "noteTr" only in ${lang.name}.`,
        );
        const second = await callAITracked(retry.prompt, TranslateSchema, {
          system: retry.system,
          model: "fast",
          maxTokens: 600,
          task: "selection.translate",
        });
        if (!looksTurkish(lang, `${second.data.translationTr} ${second.data.noteTr}`)) {
          await addLabel(callId, { verdict: "bad", source: "rule", reason: "wrong_language", corrected: second.data });
          ({ data, callId } = second);
        }
      }

      const selWords = clean.split(" ").length;
      const outWords = data.translationTr.trim().split(/\s+/).length;
      if (!located.whole && outWords > Math.max(6, selWords * 3)) {
        const retry = build(
          `Your previous answer "${data.translationTr}" translated the whole sentence. Explain ONLY the words inside ⟦ ⟧.`,
        );
        const second = await callAITracked(retry.prompt, TranslateSchema, {
          system: retry.system,
          model: "fast",
          maxTokens: 600,
          task: "selection.translate",
        });
        if (second.data.translationTr.trim().split(/\s+/).length < outWords) {
          await addLabel(callId, {
            verdict: "bad",
            source: "rule",
            reason: "translated_whole_sentence",
            corrected: second.data,
          });
          ({ data, callId } = second);
        }
      }
      return json({ ...data, callId });
    }

    // ── AI Call Rating ──
    m = p.match(/^\/api\/ai-calls\/(\d+)\/rating$/);
    if (m && method === "POST") {
      const id = Number(m[1]);
      const body = await readBody(init);
      const rating = body.rating;
      if (!(rating === "good" || rating === "bad" || rating === null)) {
        return json({ error: "rating: good | bad | null" }, 400);
      }
      const call = await db.aiCall.findUnique({ where: { id }, select: { task: true } });
      if (!call || !RATEABLE_TASKS.has(call.task)) return userError("notRateable", 404);
      if (rating) await addLabel(id, { verdict: rating, source: "user", reason: "rating" });
      else await removeLabel(id, "user", "rating");
      return json({ id, rating });
    }

    // ── Live Voice Chat (standalone, fast BYOK online conversation) ──
    if (p === "/api/live/reply" && method === "POST") {
      if (needsSetup()) {
        return json({ error: "API anahtarı gerekli. Üstteki API Ayarları'ndan ücretsiz bir anahtar ekleyebilirsin." }, 400);
      }
      const body = await readBody(init);
      const profile = await getActiveProfile();
      const targetLang = getTargetLanguage(profile?.targetLanguage)?.name ?? "English";
      const nativeLang = getLanguage(profile?.nativeLanguage ?? "tr")?.name ?? "Turkish";
      const rawLevel = String(body.level ?? profile?.cefrLevel ?? "A2").toUpperCase();
      const level = LEVELS.includes(rawLevel) ? rawLevel : "A2";
      const topic = String(body.topic ?? "free");
      const userMessage = String(body.message ?? "").trim();
      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const history = rawHistory
        .filter((h): h is { role: "user" | "assistant"; content: string } =>
          Boolean(h && typeof h === "object" && ((h as { role?: unknown }).role === "user" || (h as { role?: unknown }).role === "assistant") && typeof (h as { content?: unknown }).content === "string"),
        )
        .slice(-12)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 400) }));

      const topicRole: Record<string, string> = {
        free: "a friendly, natural conversation partner chatting about everyday life, hobbies, food, and plans",
        cafe: "a warm barista at a cozy cafe taking the user's drink and food order",
        travel: "a helpful airport or hotel receptionist assisting a traveler",
        job: "a polite, encouraging interviewer conducting a casual job interview",
      };
      const roleDesc = topicRole[topic] ?? topicRole.free;
      const isOpening = !userMessage && history.length === 0;
      const prompt = isOpening
        ? `Start the conversation naturally with one short, friendly opening question in ${targetLang}.`
        : userMessage;
      if (!prompt) return json({ error: "Boş mesaj." }, 400);

      const LiveReplySchema = z.object({ reply: z.string() });
      const goalMeta = getLearningGoalMeta(profile?.learningGoal);
      const isTrToEn = targetLang === "English" && nativeLang === "Turkish";
      const system = [
        `You are ${roleDesc}.`,
        `Speak strictly in ${targetLang} at CEFR ${level} level.`,
        goalMeta.liveContext,
        `This is a live spoken voice call: reply in 1 to 2 short, natural spoken sentences (max ~30 words total).`,
        `Do NOT use markdown, emojis, bullet points, or long grammar explanations.`,
        isTrToEn
          ? `The user is a Turkish speaker: watch gently for classic Turkish→English slips (missing a/an/the, in/on/at, "there is" vs "has", he/she, false friends, "I want" vs "I'd like"). Never lecture — just subtly model the natural correct phrasing inside your reply (gentle recast).`
          : "",
        `End with a simple natural follow-up question to keep the conversation flowing.`,
        `If the user clearly asks for help or meaning in ${nativeLang}, briefly clarify in one short sentence and continue in ${targetLang}.`,
        `Respond ONLY with JSON: {"reply": "..."}.`,
      ]
        .filter(Boolean)
        .join(" ");

      const { data } = await callAITracked(prompt, LiveReplySchema, {
        system,
        history,
        model: "fast",
        effort: "low",
        maxTokens: 220,
        task: "coach.reply",
      });
      return json({ reply: data.reply.trim() });
    }

    if (p === "/api/profile/goal" && method === "POST") {
      const body = await readBody(init);
      const profile = await getActiveProfile();
      if (!profile) return json({ error: "Aktif profil bulunamadı." }, 404);
      const data: { learningGoal?: string; requestRetention?: number } = {};
      if (typeof body.learningGoal === "string") {
        data.learningGoal = normalizeLearningGoal(body.learningGoal);
      }
      if (typeof body.requestRetention === "number") {
        data.requestRetention =
          body.requestRetention === 0.85 || body.requestRetention === 0.93 ? body.requestRetention : 0.9;
      }
      if (Object.keys(data).length > 0) {
        await db.profile.update({ where: { id: profile.id }, data });
      }
      return json({
        learningGoal: data.learningGoal ?? normalizeLearningGoal(profile.learningGoal),
        requestRetention: data.requestRetention ?? (profile.requestRetention === 0.85 || profile.requestRetention === 0.93 ? profile.requestRetention : 0.9),
      });
    }

    if (p === "/api/mistakes" && method === "GET") {
      const profile = await getActiveProfile();
      if (!profile) return json({ items: [] });
      const now = new Date();
      const rows = await db.mistake.findMany({
        where: { profileId: profile.id },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return json({
        items: rows.map((r) => ({
          id: r.id,
          original: r.original,
          corrected: r.corrected,
          type: r.type,
          explanationTr: r.explanationTr,
          source: r.source,
          reviewStep: r.reviewStep ?? 0,
          reviewDueAt: r.reviewDueAt ? r.reviewDueAt.toISOString() : null,
          isDue: isMistakeDue(r, now),
          createdAt: r.createdAt.toISOString(),
        })),
      });
    }

    const mistakeReviewMatch = p.match(/^\/api\/mistakes\/(\d+)\/review$/);
    if (mistakeReviewMatch && method === "POST") {
      const id = Number(mistakeReviewMatch[1]);
      const body = await readBody(init);
      const remembered = Boolean(body.remembered);
      const profile = await getActiveProfile();
      if (!profile) return json({ error: "Aktif profil bulunamadı." }, 404);
      const existing = await db.mistake.findUnique({ where: { id } });
      if (!existing || existing.profileId !== profile.id) {
        return json({ error: "Hata kaydı bulunamadı." }, 404);
      }
      const next = nextMistakeReview(existing.reviewStep ?? 0, remembered);
      await db.mistake.update({
        where: { id },
        data: { reviewStep: next.nextStep, reviewDueAt: next.dueDate },
      });
      return json({
        id,
        reviewStep: next.nextStep,
        reviewDueAt: next.dueDate.toISOString(),
        mastered: next.mastered,
      });
    }

    if (p === "/api/cards/tsv" && method === "GET") {
      const profile = await getActiveProfile();
      if (!profile) return json({ tsv: "", count: 0 });
      const cards = await db.card.findMany({
        where: { profileId: profile.id },
        orderBy: { createdAt: "asc" },
      });
      return json({ tsv: cardsToTsv(cards), count: cards.length });
    }

    if (p === "/api/cards/tsv" && method === "POST") {
      const body = await readBody(init);
      const raw = typeof body.tsv === "string" ? body.tsv : "";
      const rows = parseTsvCards(raw);
      if (rows.length === 0) {
        return json({ error: "Geçerli TSV satırı bulunamadı (en az: kelime [TAB] anlam)." }, 400);
      }
      const profileId = await getProfileId();
      const existing = await db.card.findMany({
        where: { profileId },
        select: { front: true },
      });
      const existingSet = new Set(existing.map((c) => c.front.toLowerCase()));
      const now = new Date();
      let added = 0;
      let skipped = 0;
      for (const r of rows) {
        const key = r.front.toLowerCase();
        if (existingSet.has(key)) {
          skipped++;
          continue;
        }
        const fresh = createEmptyCard(now);
        await db.card.create({
          data: {
            profileId,
            front: r.front,
            back: r.back,
            example: r.example,
            exampleTr: r.exampleTr || null,
            emoji: "",
            source: "tsv",
            due: fresh.due,
            stability: fresh.stability,
            difficulty: fresh.difficulty,
            elapsedDays: 0,
            scheduledDays: fresh.scheduled_days,
            learningSteps: fresh.learning_steps,
            reps: fresh.reps,
            lapses: fresh.lapses,
            state: fresh.state,
          },
        });
        existingSet.add(key);
        added++;
      }
      return json({ added, skipped, total: rows.length });
    }

    if (p === "/api/progress/heatmap" && method === "GET") {
      const profile = await getActiveProfile();
      if (!profile) return json({ days: [] });
      const sessions = await db.studySession.findMany({
        where: { profileId: profile.id },
      });
      const totals = new Map<string, number>();
      for (const s of sessions) {
        totals.set(s.date, (totals.get(s.date) ?? 0) + (s.minutes ?? 0));
      }
      const days: { date: string; minutes: number }[] = [];
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (let i = 83; i >= 0; i--) {
        const d = new Date(today.getTime() - i * 86_400_000);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        days.push({ date: key, minutes: totals.get(key) ?? 0 });
      }
      return json({ days });
    }

    if (p === "/api/live/say" && method === "POST") {
      if (needsSetup()) {
        return json({ error: "API anahtarı gerekli." }, 400);
      }
      const body = await readBody(init);
      const textTr = String(body.textTr ?? "").trim();
      if (!textTr) return json({ error: "Türkçe ifade yaz." }, 400);
      const profile = await getActiveProfile();
      const targetLang = getTargetLanguage(profile?.targetLanguage)?.name ?? "English";
      const nativeLang = getLanguage(profile?.nativeLanguage ?? "tr")?.name ?? "Turkish";
      const SaySchema = z.object({ phrase: z.string(), noteTr: z.string() });
      const { data } = await callAITracked(
        `How do I naturally say this in spoken ${targetLang}?\n"${textTr}"`,
        SaySchema,
        {
          system: `Return ONLY JSON: {"phrase": "natural short spoken ${targetLang} phrase", "noteTr": "1 short usage tip in ${nativeLang}"}.`,
          model: "fast",
          effort: "low",
          maxTokens: 160,
          task: "selection.translate",
        },
      );
      return json({ phrase: data.phrase.trim(), noteTr: data.noteTr.trim() });
    }

    if (p === "/api/live/translate" && method === "POST") {
      if (needsSetup()) {
        return json({ error: "API anahtarı gerekli." }, 400);
      }
      const body = await readBody(init);
      const text = String(body.text ?? "").trim();
      if (!text) return json({ error: "Çevrilecek metin yok." }, 400);
      const profile = await getActiveProfile();
      const targetLang = getTargetLanguage(profile?.targetLanguage)?.name ?? "English";
      const nativeLang = getLanguage(profile?.nativeLanguage ?? "tr")?.name ?? "Turkish";
      const LiveTranslateSchema = z.object({ translation: z.string() });
      const { data } = await callAITracked(
        `Translate this short spoken ${targetLang} sentence into natural ${nativeLang}:\n${text}`,
        LiveTranslateSchema,
        {
          system: `Return ONLY JSON: {"translation": "..."}. No notes or extra text.`,
          model: "fast",
          effort: "low",
          maxTokens: 180,
          task: "selection.translate",
        },
      );
      return json({ translation: data.translation.trim() });
    }

    if (p === "/api/live/history" && method === "GET") {
      const profile = await getActiveProfile();
      if (!profile) return json({ items: [] });
      const rows = await db.conversation.findMany({
        where: { profileId: profile.id },
        orderBy: { createdAt: "desc" },
        take: 40,
      });
      const liveRows = rows.filter((r) => r.scenario.startsWith("live:")).slice(0, 10);
      return json({
        items: liveRows.map((r) => {
          let parsed: { role: string; content: string }[] = [];
          try {
            parsed = JSON.parse(r.messages) as { role: string; content: string }[];
          } catch {
            parsed = [];
          }
          const userTurns = parsed.filter((m) => m.role === "user").length;
          const preview = parsed.find((m) => m.role === "user")?.content ?? parsed[0]?.content ?? "";
          return {
            id: r.id,
            topic: r.scenario.slice(5),
            userTurns,
            preview: preview.slice(0, 90),
            createdAt: r.createdAt.toISOString(),
          };
        }),
      });
    }

    if (p === "/api/live/finish" && method === "POST") {
      const body = await readBody(init);
      const topic = typeof body.topic === "string" && body.topic.trim() ? body.topic.trim() : "free";
      const rawTurns = Array.isArray(body.turns) ? body.turns : [];
      const turns = rawTurns.filter(
        (t): t is { role: "user" | "assistant"; text: string } =>
          Boolean(
            t &&
              typeof t === "object" &&
              ((t as { role?: unknown }).role === "user" || (t as { role?: unknown }).role === "assistant") &&
              typeof (t as { text?: unknown }).text === "string" &&
              (t as { text: string }).text.trim(),
          ),
      );
      const userMessages = turns.filter((t) => t.role === "user").map((t) => t.text.trim());
      if (userMessages.length < 2) {
        return json({ saved: false, mistakes: [] });
      }
      const profile = await getActiveProfile();
      if (!profile) return json({ saved: false, mistakes: [] });

      const convo = await db.conversation.create({
        data: {
          profileId: profile.id,
          scenario: `live:${topic}`,
          messages: JSON.stringify(turns.map((t) => ({ role: t.role, content: t.text.trim() }))),
          score: null,
          feedbackSummary: null,
        },
      });

      const mistakes: { original: string; corrected: string; type: string; explanationTr: string }[] = [];
      if (!needsSetup()) {
        try {
          const targetLang = getTargetLanguage(profile.targetLanguage)?.name ?? "English";
          const nativeLang = getLanguage(profile.nativeLanguage ?? "tr")?.name ?? "Turkish";
          const RadarSchema = z.object({
            mistakes: z
              .array(
                z.object({
                  original: z.string(),
                  corrected: z.string(),
                  type: z.string(),
                  explanationTr: z.string(),
                }),
              )
              .max(3),
          });
          const transcript = userMessages.map((m, i) => `${i + 1}. ${m}`).join("\n");
          const { data } = await callAITracked(
            `Find up to 3 most important real grammar/word-choice mistakes in these spoken ${targetLang} learner sentences:\n${transcript}`,
            RadarSchema,
            {
              system: `You are a supportive ${targetLang} coach for a ${nativeLang}-speaking learner. Ignore punctuation, capitalization, and speech-recognition quirks. Return ONLY JSON: {"mistakes":[{"original":"...","corrected":"...","type":"articles|prepositions|verb_tenses|word_order|pronouns|collocations|other","explanationTr":"1 short sentence in ${nativeLang}"}]}. Return {"mistakes":[]} if none.`,
              model: "fast",
              effort: "low",
              maxTokens: 420,
              task: "coach.reply",
            },
          );
          for (const m of (data.mistakes ?? []).slice(0, 3)) {
            const orig = m.original.trim();
            const corr = m.corrected.trim();
            if (!orig || !corr || orig.toLowerCase() === corr.toLowerCase()) continue;
            const entry = {
              original: orig,
              corrected: corr,
              type: m.type.trim() || "other",
              explanationTr: m.explanationTr.trim(),
            };
            mistakes.push(entry);
            await db.mistake.create({
              data: {
                profileId: profile.id,
                original: entry.original,
                corrected: entry.corrected,
                type: entry.type,
                explanationTr: entry.explanationTr,
                source: "live",
                conversationId: convo.id,
              },
            });
          }
          if (mistakes.length > 0) {
            await db.conversation.update({
              where: { id: convo.id },
              data: { feedbackSummary: `${mistakes.length} hata tespit edildi` },
            });
          }
        } catch {
          // AI özet hatası sohbetin kaydedilmesini engellemez
        }
      }

      return json({ saved: true, conversationId: convo.id, mistakes });
    }

    return json({ error: `Bilinmeyen uç nokta: ${method} ${p}` }, 404);
  } catch (err) {
    return errorResponse(err);
  }
}
