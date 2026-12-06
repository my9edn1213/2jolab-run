import type { Choice } from "./types";

/**
 * Compare a saved choice with the question's key.
 * `null` means this answer cannot be graded (older content, or the question is gone).
 */
export function gradeAnswer(choice: Choice, correctChoice: Choice | null): boolean | null {
  if (correctChoice == null) return null;
  return choice === correctChoice;
}

export interface ScoreSummary {
  correct: number;
  graded: number;
  percentage: number;
}

/** Score only answers that have a key. No graded answers means there is no score yet. */
export function summarizeScore(results: readonly (boolean | null)[]): ScoreSummary | null {
  let graded = 0;
  let correct = 0;
  for (const result of results) {
    if (result == null) continue;
    graded += 1;
    if (result) correct += 1;
  }
  if (graded === 0) return null;
  return {
    correct,
    graded,
    percentage: Math.round((correct / graded) * 100),
  };
}
