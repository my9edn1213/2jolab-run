export type DistanceStatus = "measured" | "partial" | "unavailable";

export interface Question {
  id: string;
  order: number;
  audioUrl: string;
  transcript: string;
  promptLabel?: string;
}

export interface LearningContent {
  id: string;
  title: string;
  part: "part2";
  items: Question[];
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
}

export interface ProgressSummary {
  totalDistanceMeters: number;
  totalListenedCount: number;
  uniqueCompletedCount: number;
  totalQuestionCount: number;
  completionRatio: number;
  hasAnySession: boolean;
}
