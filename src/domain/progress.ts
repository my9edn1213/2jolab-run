import type { LearnerProgress, LearningContent, Question } from "./types";

export function mergeHeardIntoProgress(
  progress: LearnerProgress | null,
  contentId: string,
  heardQuestionIds: string[],
  orderedQuestions: Question[],
  updatedAt: string,
): LearnerProgress {
  const existing = progress?.completedQuestionIds ?? [];
  const completedQuestionIds = [
    ...new Set([...existing, ...heardQuestionIds]),
  ];
  return {
    contentId,
    completedQuestionIds,
    nextQuestionId: computeNextQuestionId(orderedQuestions, completedQuestionIds),
    updatedAt,
  };
}

export function computeNextQuestionId(
  orderedQuestions: Question[],
  completedQuestionIds: string[],
): string | null {
  const completed = new Set(completedQuestionIds);
  const sorted = [...orderedQuestions].sort((a, b) => a.order - b.order);
  const next = sorted.find((q) => !completed.has(q.id));
  return next?.id ?? null;
}

export function completionRatioInputs(
  completedCount: number,
  totalQuestionCount: number,
): { uniqueCompletedCount: number; totalQuestionCount: number; completionRatio: number } {
  const total = Math.max(0, totalQuestionCount);
  const unique = Math.max(0, completedCount);
  return {
    uniqueCompletedCount: unique,
    totalQuestionCount: total,
    completionRatio: total === 0 ? 0 : unique / total,
  };
}

export function resolveStartQuestionId(
  content: LearningContent,
  progress: LearnerProgress | null,
): string {
  if (progress?.nextQuestionId) {
    const exists = content.items.some((q) => q.id === progress.nextQuestionId);
    if (exists) return progress.nextQuestionId;
  }
  const sorted = [...content.items].sort((a, b) => a.order - b.order);
  return sorted[0]!.id;
}
