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
