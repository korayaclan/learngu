export type LearningGoal = "general" | "travel" | "work_tech" | "exam";

export type LearningGoalMeta = {
  id: LearningGoal;
  icon: string;
  labelTr: string;
  labelEn: string;
  descTr: string;
  descEn: string;
  /** Prompt descriptor for who the learner is. */
  learnerRole: string;
  /** Domain focus for example sentences and flashcards. */
  cardDomain: string;
  /** Domain focus for grammar lessons and exercises. */
  lessonDomain: string;
  /** Short hint for live voice chat context. */
  liveContext: string;
};

export const LEARNING_GOALS: LearningGoalMeta[] = [
  {
    id: "general",
    icon: "💬",
    labelTr: "Genel",
    labelEn: "General",
    descTr: "Günlük hayat ve sohbet",
    descEn: "Everyday life & conversation",
    learnerRole: "learner preparing for everyday life and real-world conversations",
    cardDomain: "everyday life, friends, home, hobbies, or daily routines",
    lessonDomain: "everyday life, family, food, hobbies, plans, or casual conversations",
    liveContext: "Keep vocabulary grounded in everyday spoken situations.",
  },
  {
    id: "travel",
    icon: "✈️",
    labelTr: "Seyahat",
    labelEn: "Travel",
    descTr: "Havalimanı, otel ve yön",
    descEn: "Airports, hotels & directions",
    learnerRole: "traveler who wants to communicate confidently abroad",
    cardDomain: "travel, airports, hotels, restaurants, directions, or sightseeing",
    lessonDomain: "travel, booking hotels, airports, cafes, directions, or meeting people abroad",
    liveContext: "Favor practical travel and real-life hospitality phrases when natural.",
  },
  {
    id: "work_tech",
    icon: "💼",
    labelTr: "İş / Yazılım",
    labelEn: "Work / Tech",
    descTr: "Ofis, toplantı ve teknoloji",
    descEn: "Office, meetings & tech",
    learnerRole: "professional working in tech or an international workplace",
    cardDomain: "work, software teams, meetings, emails, or daily life abroad",
    lessonDomain: "work, software teams, interviews, meetings, or daily life abroad",
    liveContext: "Include practical workplace and professional phrasing when relevant.",
  },
  {
    id: "exam",
    icon: "📝",
    labelTr: "Sınav",
    labelEn: "Exam Prep",
    descTr: "YDS, IELTS ve akademik",
    descEn: "IELTS, YDS & academic",
    learnerRole: "student preparing for English proficiency exams (such as IELTS, TOEFL, or YDS)",
    cardDomain: "clear academic, news, work, or everyday exam-relevant contexts",
    lessonDomain: "general life, education, society, news, or clear exam-style contexts",
    liveContext: "Encourage clear, well-structured answers suitable for speaking exams.",
  },
];

export function normalizeLearningGoal(raw?: string | null): LearningGoal {
  if (raw === "travel" || raw === "work_tech" || raw === "exam" || raw === "general") {
    return raw;
  }
  return "general";
}

export function getLearningGoalMeta(raw?: string | null): LearningGoalMeta {
  const id = normalizeLearningGoal(raw);
  return LEARNING_GOALS.find((g) => g.id === id) ?? LEARNING_GOALS[0];
}
