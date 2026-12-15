export type ExerciseKind = "multiple_choice" | "fill_blank" | "translate";

export type ExerciseDTO = {
  kind: ExerciseKind;
  prompt: string;
  options: string[];
};

export type AnswerResult = {
  given: string;
  correct: boolean;
  /** Beklenen cevap (cevaplandıktan sonra gösterilir). */
  answer: string;
  /** Çeviride kullanıcının cümlesinin düzeltilmiş hali. */
  corrected?: string;
  /** Yanlış cevapta öğrencinin kendi cevabına özel açıklama ("'deployed' doğru ama 'is' fazla..."). */
  feedbackTr?: string;
  /** Kuralın genel açıklaması. */
  explanationTr: string;
};

export type LessonDTO = {
  id: number;
  date: string;
  topic: string;
  topicLabel: string;
  titleTr: string;
  explanationTr: string;
  examples: { en: string; tr: string }[];
  exercises: ExerciseDTO[];
  answers: Record<number, AnswerResult>;
  /** "Bu soru hatalı" diye işaretlenen alıştırmaların sırası. */
  flags: number[];
  /** 10 alıştırma bitince doğru sayısı; bitmediyse null. */
  score: number | null;
};

export type TopicOption = { type: string; label: string; score: number };

export type CompletedLessonDTO = {
  id: number;
  date: string;
  topic: string;
  topicLabel: string;
  titleTr: string;
  score: number;
  total: number;
};

export type LessonStateDTO = {
  lesson: LessonDTO | null;
  completedLessons: CompletedLessonDTO[];
  suggestedTopic: string;
  /** Seçilebilecek konular; zayıf konu puanına göre sıralı. */
  topics: TopicOption[];
};
