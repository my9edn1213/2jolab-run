import type { LearningContent, Question } from "../domain/types";
import type { PracticeLogEntry } from "./practice-log";

/**
 * Questions to review: those whose most recent graded answer was wrong. A question you get
 * right in a review drops out. Skips are not in the log, and ungraded rows are ignored.
 * Questions that are no longer in the content are left out. The order follows the content.
 */
export function weakQuestions(
  log: readonly PracticeLogEntry[],
  content: LearningContent | null,
): Question[] {
  if (!content) return [];
  const latest = new Map<string, { at: number; index: number; correct: boolean }>();
  log.forEach((row, index) => {
    if (row.correct == null) return;
    const parsed = Date.parse(row.timestamp);
    const at = Number.isFinite(parsed) ? parsed : 0;
    const seen = latest.get(row.questionId);
    if (!seen || at > seen.at || (at === seen.at && index > seen.index)) {
      latest.set(row.questionId, { at, index, correct: row.correct });
    }
  });
  return [...content.items]
    .filter((item) => latest.get(item.id)?.correct === false)
    .sort((a, b) => a.order - b.order);
}

/** The content narrowed to the questions to review, or null when there are none. */
export function reviewContent(
  log: readonly PracticeLogEntry[],
  content: LearningContent | null,
): LearningContent | null {
  if (!content) return null;
  const items = weakQuestions(log, content);
  return items.length === 0 ? null : { ...content, items };
}
