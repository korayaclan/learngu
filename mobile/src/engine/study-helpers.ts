/**
 * Learngu CE v0.5.0 — Saf yardımcı fonksiyonlar:
 *  - Hata tekrarı aralıklı planlayıcı (1 / 3 / 7 / 16 / 35 gün)
 *  - Leech (sürekli unutulan kart) tespiti
 *  - UTF-8 TSV kelime kartı içe / dışa aktarımı (Anki uyumlu)
 */

export const MISTAKE_REVIEW_STEPS_DAYS = [1, 3, 7, 16, 35] as const;

export function nextMistakeReview(
  currentStep: number,
  remembered: boolean,
  now = new Date(),
): { nextStep: number; dueDate: Date; mastered: boolean } {
  const safeStep = Number.isFinite(currentStep) && currentStep >= 0 ? Math.floor(currentStep) : 0;
  if (!remembered) {
    const dueDate = new Date(now.getTime() + MISTAKE_REVIEW_STEPS_DAYS[0] * 86_400_000);
    return { nextStep: 0, dueDate, mastered: false };
  }
  const nextStep = safeStep + 1;
  if (nextStep >= MISTAKE_REVIEW_STEPS_DAYS.length) {
    // Tüm 5 aşama tamamlandı (1→3→7→16→35): uzun süreli pekişti
    const dueDate = new Date(now.getTime() + 90 * 86_400_000);
    return { nextStep: MISTAKE_REVIEW_STEPS_DAYS.length, dueDate, mastered: true };
  }
  const days = MISTAKE_REVIEW_STEPS_DAYS[nextStep];
  const dueDate = new Date(now.getTime() + days * 86_400_000);
  return { nextStep, dueDate, mastered: false };
}

export function isMistakeDue(
  m: { reviewStep?: number | null; reviewDueAt?: string | Date | null; createdAt: string | Date },
  now = new Date(),
): boolean {
  const step = m.reviewStep ?? 0;
  if (step >= MISTAKE_REVIEW_STEPS_DAYS.length) return false;
  if (m.reviewDueAt) {
    return new Date(m.reviewDueAt).getTime() <= now.getTime();
  }
  // Eski kayıtlarda reviewDueAt yoksa oluşturulma tarihinden 1 gün sonra tekrara düşer
  return new Date(m.createdAt).getTime() + MISTAKE_REVIEW_STEPS_DAYS[0] * 86_400_000 <= now.getTime();
}

export const LEECH_THRESHOLD = 6;

export function isLeechCard(lapses: number): boolean {
  return lapses >= LEECH_THRESHOLD;
}

export type TsvCardRow = {
  front: string;
  back: string;
  example: string;
  exampleTr: string;
};

function cleanCell(v: string | null | undefined): string {
  return (v ?? "").replace(/\r?\n/g, " ").replace(/\t/g, " ").trim();
}

export function cardsToTsv(
  cards: { front: string; back: string; example?: string | null; exampleTr?: string | null }[],
): string {
  const header = "front\tback\texample\texampleTr";
  const lines = cards.map((c) =>
    [cleanCell(c.front), cleanCell(c.back), cleanCell(c.example), cleanCell(c.exampleTr)].join("\t"),
  );
  return [header, ...lines].join("\n");
}

export function parseTsvCards(raw: string): TsvCardRow[] {
  const lines = raw.split(/\r?\n/);
  const out: TsvCardRow[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    const cols = lines[i].split("\t").map((c) => c.trim());
    if (cols.length < 2) continue;
    const [front, back, example = "", exampleTr = ""] = cols;
    // Başlık satırını atla
    if (i === 0 && front.toLowerCase() === "front" && back.toLowerCase() === "back") continue;
    if (!front || !back) continue;
    out.push({ front, back, example, exampleTr });
  }
  return out;
}

/**
 * M7 — Yazım hatası toleranslı (fuzzy) kelime arama.
 * Alt dize eşleşmesi hızlı yoldur; eşleşmezse kelime parçalarında
 * Damerau-Levenshtein mesafesine bakar (kısa sorgularda ≤ 1, 6+ karakterde ≤ 2).
 */
export function damerauDistance(a: string, b: string): number {
  const s = [...a];
  const t = [...b];
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;
  const d: number[][] = Array.from({ length: s.length + 1 }, (_, i) => [i, ...Array(t.length).fill(0)]);
  for (let j = 1; j <= t.length; j++) d[0][j] = j;
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[s.length][t.length];
}

export function fuzzyMatches(text: string, query: string, locale = "en"): boolean {
  const q = query.trim().toLocaleLowerCase(locale);
  if (!q) return true;
  const hay = text.toLocaleLowerCase(locale);
  if (hay.includes(q)) return true;
  if (q.length < 3) return false;
  const maxDist = q.length >= 6 ? 2 : 1;
  const tokens = hay.split(/[\s,;/()\-–—]+/).filter((w) => w.length >= 2);
  for (const tok of tokens) {
    if (Math.abs(tok.length - q.length) <= maxDist && damerauDistance(tok, q) <= maxDist) {
      return true;
    }
    if (tok.length > q.length + 1) {
      const prefix = tok.slice(0, q.length);
      if (damerauDistance(prefix, q) <= 1) return true;
    }
  }
  return false;
}

/**
 * L1 — İngilizce telaffuz aksanı tercihi (ABD / İngiltere).
 * localStorage altında saklanır ve değiştiğinde "learngu:accent-changed" olayı yayınlanır.
 */
export type EnglishAccent = "en-US" | "en-GB";
export const ACCENT_STORAGE_KEY = "learngu.englishAccent";
export const ACCENT_CHANGED_EVENT = "learngu:accent-changed";

export function getEnglishAccent(): EnglishAccent {
  try {
    if (typeof window === "undefined") return "en-US";
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    return raw === "en-GB" ? "en-GB" : "en-US";
  } catch {
    return "en-US";
  }
}

export function setEnglishAccent(accent: EnglishAccent): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    window.dispatchEvent(new CustomEvent(ACCENT_CHANGED_EVENT, { detail: accent }));
  } catch {
    // depolama kapalıysa sessizce yoksay
  }
}

