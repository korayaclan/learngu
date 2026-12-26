import { describe, expect, it } from "vitest";
import { STARTER_DECKS } from "../../data/starter-decks";
import {
  cardsToTsv,
  isLeechCard,
  isMistakeDue,
  MISTAKE_REVIEW_STEPS_DAYS,
  nextMistakeReview,
  parseTsvCards,
} from "../study-helpers";

describe("mistake review scheduler (1/3/7/16/35)", () => {
  const base = new Date("2026-01-01T12:00:00Z");

  it("advances through 1 -> 3 -> 7 -> 16 -> 35 days and then marks mastered", () => {
    expect([...MISTAKE_REVIEW_STEPS_DAYS]).toEqual([1, 3, 7, 16, 35]);

    const r1 = nextMistakeReview(0, true, base);
    expect(r1.nextStep).toBe(1);
    expect(r1.mastered).toBe(false);
    expect(Math.round((r1.dueDate.getTime() - base.getTime()) / 86_400_000)).toBe(3);

    const r2 = nextMistakeReview(1, true, base);
    expect(r2.nextStep).toBe(2);
    expect(Math.round((r2.dueDate.getTime() - base.getTime()) / 86_400_000)).toBe(7);

    const r3 = nextMistakeReview(2, true, base);
    expect(r3.nextStep).toBe(3);
    expect(Math.round((r3.dueDate.getTime() - base.getTime()) / 86_400_000)).toBe(16);

    const r4 = nextMistakeReview(3, true, base);
    expect(r4.nextStep).toBe(4);
    expect(Math.round((r4.dueDate.getTime() - base.getTime()) / 86_400_000)).toBe(35);

    const r5 = nextMistakeReview(4, true, base);
    expect(r5.nextStep).toBe(5);
    expect(r5.mastered).toBe(true);
  });

  it("resets to step 0 (1 day) when forgotten", () => {
    const r = nextMistakeReview(3, false, base);
    expect(r.nextStep).toBe(0);
    expect(r.mastered).toBe(false);
    expect(Math.round((r.dueDate.getTime() - base.getTime()) / 86_400_000)).toBe(1);
  });

  it("evaluates isMistakeDue accurately", () => {
    const oldCreated = "2025-12-20T00:00:00Z";
    const freshCreated = "2026-01-01T10:00:00Z";
    expect(isMistakeDue({ createdAt: oldCreated }, base)).toBe(true);
    expect(isMistakeDue({ createdAt: freshCreated }, base)).toBe(false);
    expect(isMistakeDue({ createdAt: oldCreated, reviewStep: 5 }, base)).toBe(false);
    expect(isMistakeDue({ createdAt: oldCreated, reviewDueAt: "2026-01-05T00:00:00Z" }, base)).toBe(false);
    expect(isMistakeDue({ createdAt: oldCreated, reviewDueAt: "2025-12-31T00:00:00Z" }, base)).toBe(true);
  });
});

describe("leech detection", () => {
  it("flags cards with 6 or more lapses", () => {
    expect(isLeechCard(0)).toBe(false);
    expect(isLeechCard(5)).toBe(false);
    expect(isLeechCard(6)).toBe(true);
    expect(isLeechCard(12)).toBe(true);
  });
});

describe("TSV export / import", () => {
  it("round-trips cards cleanly and skips header / blank lines", () => {
    const tsv = cardsToTsv([
      { front: "umbrella", back: "şemsiye", example: "Take an umbrella.", exampleTr: "Şemsiye al." },
      { front: "receipt", back: "fiş\tmakbuz", example: "Can I have\nthe receipt?", exampleTr: null },
    ]);
    const parsed = parseTsvCards(`${tsv}\r\n\r\n# comment\r\n`);
    expect(parsed).toEqual([
      { front: "umbrella", back: "şemsiye", example: "Take an umbrella.", exampleTr: "Şemsiye al." },
      { front: "receipt", back: "fiş makbuz", example: "Can I have the receipt?", exampleTr: "" },
    ]);
  });
});

describe("offline starter decks integrity", () => {
  it("contains 120 unique non-empty cards across 4 decks", () => {
    expect(STARTER_DECKS).toHaveLength(4);
    let total = 0;
    for (const deck of STARTER_DECKS) {
      const seen = new Set<string>();
      for (const c of deck.cards) {
        expect(c.front.trim().length).toBeGreaterThan(0);
        expect(c.back.trim().length).toBeGreaterThan(0);
        expect(c.example.trim().length).toBeGreaterThan(0);
        const key = c.front.toLowerCase();
        expect(seen.has(key)).toBe(false);
        seen.add(key);
        total++;
      }
    }
    expect(total).toBe(120);
  });
});
