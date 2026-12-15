import { beforeEach, describe, expect, it } from "vitest";
import { db, exportDatabaseSnapshot, importDatabaseSnapshot } from "../db";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const EMPTY_SNAPSHOT = JSON.stringify({
  version: 1,
  nextIds: {
    profile: 1,
    studySession: 1,
    mistake: 1,
    card: 1,
    conversation: 1,
    lesson: 1,
    reading: 1,
    aiCall: 1,
    aiLabel: 1,
  },
  tables: {
    profile: [],
    studySession: [],
    mistake: [],
    card: [],
    conversation: [],
    lesson: [],
    reading: [],
    aiCall: [],
    aiLabel: [],
  },
});

beforeEach(async () => {
  Object.defineProperty(globalThis, "localStorage", {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
  await importDatabaseSnapshot(EMPTY_SNAPSHOT);
});

describe("mobile local Prisma-compatible DB engine", () => {
  it("supports create, findUnique, update with increment, upsert, and _count include", async () => {
    const p = await db.profile.create({
      data: { name: "Koray", targetLanguage: "en", nativeLanguage: "tr" },
    });
    expect(p.id).toBe(1);
    expect(p.cefrLevel).toBe("A2");

    await db.card.create({
      data: { profileId: p.id, front: "hello", back: "merhaba", example: "Hello world!" },
    });
    await db.card.create({
      data: { profileId: p.id, front: "book", back: "kitap", example: "Read a book." },
    });

    const withCounts = (await db.profile.findUnique({
      where: { id: p.id },
      include: { _count: { select: { cards: true, lessons: true, conversations: true } } },
    })) as ({ _count: { cards: number; lessons: number; conversations: number } } | null);
    expect(withCounts?._count.cards).toBe(2);
    expect(withCounts?._count.lessons).toBe(0);

    // Composite unique upsert + increment
    const s1 = await db.studySession.upsert({
      where: { profileId_date_block: { profileId: p.id, date: "2026-12-15", block: "vocab" } },
      create: { profileId: p.id, date: "2026-12-15", block: "vocab", minutes: 5 },
      update: { minutes: { increment: 5 } },
    });
    expect(s1.minutes).toBe(5);

    const s2 = await db.studySession.upsert({
      where: { profileId_date_block: { profileId: p.id, date: "2026-12-15", block: "vocab" } },
      create: { profileId: p.id, date: "2026-12-15", block: "vocab", minutes: 5 },
      update: { minutes: { increment: 10 } },
    });
    expect(s2.minutes).toBe(15);
  });

  it("supports where operators (lte, in, not, contains), orderBy, take, and select", async () => {
    const p = await db.profile.create({ data: { name: "Test", targetLanguage: "en" } });
    const t1 = new Date("2026-12-10T10:00:00.000Z");
    const t2 = new Date("2026-12-15T10:00:00.000Z");
    const t3 = new Date("2026-12-20T10:00:00.000Z");

    await db.card.create({ data: { profileId: p.id, front: "apple", back: "elma", due: t2, state: 1 } });
    await db.card.create({ data: { profileId: p.id, front: "apricot", back: "kayısı", due: t1, state: 2 } });
    await db.card.create({ data: { profileId: p.id, front: "banana", back: "muz", due: t3, state: 0 } });

    const due = await db.card.findMany({
      where: { profileId: p.id, due: { lte: new Date("2026-12-16T00:00:00.000Z") }, state: { in: [1, 2] } },
      orderBy: { due: "asc" },
      select: { front: true },
    });
    expect(due.map((c) => c.front)).toEqual(["apricot", "apple"]);

    const contains = await db.card.findMany({
      where: { profileId: p.id, front: { contains: "ap" }, state: { not: 1 } },
      take: 5,
    });
    expect(contains).toHaveLength(1);
    expect(contains[0].front).toBe("apricot");
  });

  it("cascades profile deletion without touching other profiles", async () => {
    const p1 = await db.profile.create({ data: { name: "P1", targetLanguage: "en" } });
    const p2 = await db.profile.create({ data: { name: "P2", targetLanguage: "fr" } });

    await db.card.create({ data: { profileId: p1.id, front: "cat", back: "kedi" } });
    await db.card.create({ data: { profileId: p2.id, front: "chat", back: "kedi" } });
    await db.lesson.create({
      data: { profileId: p1.id, topic: "Past Simple", level: "A1", explanation: "...", exercises: "[]" },
    });
    await db.conversation.create({
      data: { profileId: p1.id, scenario: "intro", messages: "[]" },
    });

    await db.profile.delete({ where: { id: p1.id } });

    expect(await db.profile.count()).toBe(1);
    expect(await db.card.count({ where: { profileId: p1.id } })).toBe(0);
    expect(await db.lesson.count({ where: { profileId: p1.id } })).toBe(0);
    expect(await db.conversation.count({ where: { profileId: p1.id } })).toBe(0);
    expect(await db.card.count({ where: { profileId: p2.id } })).toBe(1);
  });

  it("round-trips exportDatabaseSnapshot and importDatabaseSnapshot with Date hydration", async () => {
    const p = await db.profile.create({ data: { name: "BackupUser", targetLanguage: "en" } });
    const dueDate = new Date("2026-12-25T12:00:00.000Z");
    await db.card.create({ data: { profileId: p.id, front: "snow", back: "kar", due: dueDate } });

    const snap = await exportDatabaseSnapshot();
    await importDatabaseSnapshot(EMPTY_SNAPSHOT);
    expect(await db.profile.count()).toBe(0);

    await importDatabaseSnapshot(snap);
    const restored = await db.card.findFirst({ where: { front: "snow" } });
    expect(restored?.back).toBe("kar");
    expect(restored?.due).toBeInstanceOf(Date);
    expect(restored?.due.toISOString()).toBe(dueDate.toISOString());
  });

  it("prunes unlabelled aiCall rows above 200 while preserving labelled rows", async () => {
    const labelledCall = await db.aiCall.create({
      data: { task: "coach.reply", provider: "openai", model: "gemini-3.8-flash", prompt: "keep-me", latencyMs: 50 },
    });
    await db.aiLabel.create({
      data: { callId: labelledCall.id, verdict: "good", source: "user", reason: "rating" },
    });

    for (let i = 0; i < 215; i++) {
      await db.aiCall.create({
        data: { task: "other", provider: "openai", model: "gemini-3.8-flash", prompt: `p-${i}`, latencyMs: 10 },
      });
    }

    const total = await db.aiCall.count();
    expect(total).toBeLessThanOrEqual(200);

    const stillThere = await db.aiCall.findUnique({ where: { id: labelledCall.id } });
    expect(stillThere?.prompt).toBe("keep-me");
  });
});
