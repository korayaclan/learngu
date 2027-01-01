import { describe, expect, it } from "vitest";
import { CLOZE_SENTENCES } from "../../data/cloze-sentences";
import { MINIMAL_PAIRS } from "../../data/minimal-pairs";
import { fuzzyMatches, getEnglishAccent } from "../study-helpers";

describe("v0.6.0 — M7 Fuzzy search", () => {
  it("matches exact and substring queries", () => {
    expect(fuzzyMatches("receipt", "rec")).toBe(true);
    expect(fuzzyMatches("look forward to", "forward")).toBe(true);
    expect(fuzzyMatches("umbrella", "")).toBe(true);
  });

  it("tolerates small typos and transpositions", () => {
    expect(fuzzyMatches("receipt", "reciept")).toBe(true);
    expect(fuzzyMatches("actually", "actualy")).toBe(true);
    expect(fuzzyMatches("meeting", "meting")).toBe(true);
    expect(fuzzyMatches("fatura, makbuz", "makbz")).toBe(true);
  });

  it("rejects unrelated words", () => {
    expect(fuzzyMatches("receipt", "banana")).toBe(false);
    expect(fuzzyMatches("umbrella", "xy")).toBe(false);
  });
});

describe("v0.6.0 — L1 Accent helper & Minimal pairs", () => {
  it("defaults safely to en-US without browser storage", () => {
    expect(getEnglishAccent()).toBe("en-US");
  });

  it("contains 30 valid distinct minimal pairs", () => {
    expect(MINIMAL_PAIRS).toHaveLength(30);
    const ids = new Set<string>();
    for (const p of MINIMAL_PAIRS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(p.a.trim().length).toBeGreaterThan(0);
      expect(p.b.trim().length).toBeGreaterThan(0);
      expect(p.a.toLowerCase()).not.toBe(p.b.toLowerCase());
      expect(p.ipaA).toContain("/");
      expect(p.ipaB).toContain("/");
      expect(p.tipTr.trim().length).toBeGreaterThan(5);
      expect(p.tipEn.trim().length).toBeGreaterThan(5);
    }
  });
});

describe("v0.6.0 — M4 Cloze & Dictation sentence pool", () => {
  it("contains 45 valid sentences with ___ blank and matching answer option", () => {
    expect(CLOZE_SENTENCES).toHaveLength(45);
    const ids = new Set<string>();
    for (const s of CLOZE_SENTENCES) {
      expect(ids.has(s.id)).toBe(false);
      ids.add(s.id);
      expect(s.sentence).toContain("___");
      expect(s.options).toHaveLength(3);
      expect(s.options).toContain(s.answer);
      expect(s.full.trim().length).toBeGreaterThan(5);
      expect(s.tr.trim().length).toBeGreaterThan(3);
      expect(s.noteTr.trim().length).toBeGreaterThan(5);
    }
  });
});
