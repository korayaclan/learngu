/** Prisma şemasındaki modellerin TypeScript karşılıkları (prisma/schema.prisma ile birebir). */

export interface Profile {
  id: number;
  name: string;
  avatar: string;
  nativeLanguage: string | null;
  targetLanguage: string;
  cefrLevel: string;
  levelProgress: number;
  dailyGoalMinutes: number;
  learningGoal?: string | null;
  requestRetention?: number | null;
  streakDays: number;
  lastStudyDate: Date | null;
  placementDone: boolean;
  placementAt: Date | null;
  placementResult: string | null;
  lastUsedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudySession {
  id: number;
  profileId: number;
  date: string;
  block: string;
  minutes: number;
  completed: boolean;
  createdAt: Date;
}

export interface Mistake {
  id: number;
  profileId: number;
  original: string;
  corrected: string;
  type: string;
  explanationTr: string;
  source: string;
  flaggedWrong: boolean;
  conversationId: number | null;
  aiCallId: number | null;
  reviewStep?: number;
  reviewDueAt?: Date | null;
  createdAt: Date;
}

export interface Card {
  id: number;
  profileId: number;
  front: string;
  back: string;
  example: string;
  exampleTr: string | null;
  emoji: string | null;
  source: string;
  due: Date;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: number;
  lastReview: Date | null;
  firstReviewedAt: Date | null;
  createdAt: Date;
}

export interface Conversation {
  id: number;
  profileId: number;
  scenario: string;
  messages: string;
  score: number | null;
  feedbackSummary: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Lesson {
  id: number;
  profileId: number;
  date: string;
  topic: string;
  content: string;
  score: number | null;
  aiCallId: number | null;
  createdAt: Date;
}

export interface Reading {
  id: number;
  profileId: number;
  date: string;
  level: string;
  topic: string;
  content: string;
  score: number | null;
  aiCallId: number | null;
  createdAt: Date;
}

export interface AiCall {
  id: number;
  task: string;
  provider: string;
  model: string;
  system: string;
  history: string;
  prompt: string;
  output: string | null;
  error: string | null;
  latencyMs: number;
  createdAt: Date;
}

export interface AiLabel {
  id: number;
  callId: number;
  verdict: string;
  source: string;
  reason: string;
  corrected: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class PrismaClientKnownRequestError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "PrismaClientKnownRequestError";
    this.code = code;
  }
}

export const Prisma = {
  PrismaClientKnownRequestError,
};
