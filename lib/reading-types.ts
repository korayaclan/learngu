/** Dinleme + okuma: istemci ve sunucunun paylaştığı tipler (PLAN.md "Günlük program" 3). */
import type { Messages } from "@/lib/i18n";

export const READING_TOPICS = [
  { key: "daily_life", hint: "everyday life in a city: shopping, neighbours, weekends, routines" },
  { key: "work_tech", hint: "work in a software team, remote work, meetings, a new app or tool" },
  { key: "travel", hint: "a trip, airports, hotels, visiting a new city" },
  { key: "living_abroad", hint: "moving to a new country: flat, bank, language, making friends" },
  { key: "food_culture", hint: "food, cooking, festivals and traditions in different countries" },
  { key: "health_sport", hint: "sport, healthy habits, sleep, a visit to the doctor" },
  { key: "people", hint: "a short story about an interesting person and their life" },
  { key: "science_news", hint: "a simple news-style text about science, nature or technology" },
] as const;

export type ReadingTopic = (typeof READING_TOPICS)[number]["key"];

export function readingTopicLabel(key: string, t: Messages) {
  return t.readingTopics[key] ?? key;
}

export type ReadingQuestionDTO = {
  /** listening: metni görmeden, dinleyerek; reading: metni okuyarak cevaplanır. */
  part: "listening" | "reading";
  question: string;
  options: string[];
};

export type ReadingAnswer = {
  given: string;
  correct: boolean;
  answer: string;
  explanationTr: string;
};

export type KeyWordDTO = { word: string; meaningTr: string; /** Kartlara eklendi mi */ added: boolean };

export type ReadingDTO = {
  id: number;
  date: string;
  level: string;
  topic: string;
  topicLabel: string;
  titleEn: string;
  titleTr: string;
  paragraphs: string[];
  /** Metni okuyan Kokoro sesi. */
  voice: string;
  questions: ReadingQuestionDTO[];
  keyWords: KeyWordDTO[];
  answers: Record<number, ReadingAnswer>;
  /** "Bu soru hatalı" diye işaretlenen soruların sırası. */
  flags: number[];
  /** Metin açıldı mı (dinleme bölümü bitti). */
  revealed: boolean;
  score: number | null;
};

export type CompletedReadingDTO = {
  id: number;
  date: string;
  topic: string;
  topicLabel: string;
  titleEn: string;
  titleTr: string;
  score: number;
  total: number;
};

export type ReadingStateDTO = {
  reading: ReadingDTO | null;
  completedReadings: CompletedReadingDTO[];
  topics: { key: string; label: string }[];
  suggestedTopic: string;
};
