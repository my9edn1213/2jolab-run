export type DistanceStatus = "measured" | "partial" | "unavailable";

export interface Question {
  id: string;
  order: number;
  audioUrl: string;
  transcript: string;
  promptLabel?: string;
  /** Which question pack the item belongs to. */
  packId?: string;
  /** Spoken A/B/C responses, in label order. Exactly one is the answer. */
  choices: Record<Choice, string>;
  correctChoice: Choice;
}

export interface QuestionPack {
  id: string;
  title: string;
  description?: string;
}

export interface LearningContent {
  id: string;
  title: string;
  part: "part2";
  /** Optional groups of items. Older manifests have none. */
  packs?: QuestionPack[];
  items: Question[];
}

export interface PackProgress {
  id: string;
  title: string;
  completed: number;
  total: number;
}

export interface LearnerProgress {
  contentId: string;
  nextQuestionId: string | null;
  completedQuestionIds: string[];
  updatedAt: string;
}

export interface LearningSession {
  id: string;
  contentId: string;
  startedAt: string;
  endedAt: string | null;
  status: "ready" | "active" | "ended";
  heardQuestionIds: string[];
  listenedCount: number;
  distanceMeters: number | null;
  distanceStatus: DistanceStatus;
  cursorQuestionId: string | null;
  /** Samples taken about once a second while a sensor was connected. */
  heartSamples?: { offsetMs: number; bpm: number }[];
  fitTargetBpm?: number | null;
  fitTargetSource?: "default" | "personal" | null;
}

export interface ProgressSummary {
  totalDistanceMeters: number;
  totalListenedCount: number;
  uniqueCompletedCount: number;
  totalQuestionCount: number;
  completionRatio: number;
  hasAnySession: boolean;
  sessionCount: number;
  /** Sessions that have a measured distance. */
  measuredSessionCount: number;
  /** Per-pack completion, present when the content has packs. */
  packs?: PackProgress[];
}

/** Part 2 response choice. Voice and buttons share this set. */
export type Choice = "A" | "B" | "C";

export type AnswerInputMethod = "voice" | "button";

/** One accepted answer. Skips are not stored. */
export interface QuestionAnswer {
  id: string;
  sessionId: string;
  questionId: string;
  choice: Choice;
  inputMethod: AnswerInputMethod;
  answeredAt: string;
  /** Present when a sensor was connected. Older rows omit these. */
  heartRateBpm?: number | null;
  fitScore?: number | null;
  correct?: boolean | null;
  responseTimeMs?: number | null;
}
