import type {
  LearnerProgress,
  LearningContent,
  LearningSession,
  ProgressSummary,
  Question,
} from "./types";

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

/**
 * Totals across finished sessions. Sessions with no measured distance count toward
 * questions heard but add nothing to the distance.
 */
export function summarizeProgress(
  sessions: readonly LearningSession[],
  progress: LearnerProgress | null,
  content: LearningContent | null,
): ProgressSummary {
  const finished = sessions.filter((session) => session.status === "ended");
  let totalDistanceMeters = 0;
  let totalListenedCount = 0;
  let measuredSessionCount = 0;
  for (const session of finished) {
    totalListenedCount += session.listenedCount;
    if (session.distanceMeters != null && Number.isFinite(session.distanceMeters)) {
      totalDistanceMeters += session.distanceMeters;
      measuredSessionCount += 1;
    }
  }
  const ids = new Set(content?.items.map((item) => item.id) ?? []);
  const done = new Set((progress?.completedQuestionIds ?? []).filter((id) => ids.has(id)));
  const summary: ProgressSummary = {
    totalDistanceMeters,
    totalListenedCount,
    sessionCount: finished.length,
    measuredSessionCount,
    hasAnySession: finished.length > 0,
    ...completionRatioInputs(done.size, ids.size),
  };
  if (content?.packs && content.packs.length > 0) {
    summary.packs = content.packs.map((pack) => {
      const items = content.items.filter((item) => (item.packId ?? content.packs![0]!.id) === pack.id);
      return {
        id: pack.id,
        title: pack.title,
        completed: items.filter((item) => done.has(item.id)).length,
        total: items.length,
      };
    });
  }
  return summary;
}
