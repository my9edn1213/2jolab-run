import type { LearningContent, Question, QuestionAnswer } from "./types";

export interface ReviewEntry {
  questionId: string;
  question: Question | null;
  /** Null when the question was heard but skipped. */
  answer: QuestionAnswer | null;
}

/**
 * Every question heard in a session, in the order it was heard. Answered questions carry
 * their saved answers; a heard question with no answer is a skip.
 */
export function buildReview(
  heardQuestionIds: readonly string[],
  answers: readonly QuestionAnswer[],
  content: LearningContent | null,
): ReviewEntry[] {
  const lookup = (id: string) => content?.items.find((item) => item.id === id) ?? null;
  const byQuestion = new Map<string, QuestionAnswer[]>();
  for (const answer of [...answers].sort((a, b) => a.answeredAt.localeCompare(b.answeredAt))) {
    const list = byQuestion.get(answer.questionId) ?? [];
    list.push(answer);
    byQuestion.set(answer.questionId, list);
  }
  const entries: ReviewEntry[] = [];
  const seen = new Set<string>();
  for (const id of heardQuestionIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const saved = byQuestion.get(id);
    if (!saved || saved.length === 0) {
      entries.push({ questionId: id, question: lookup(id), answer: null });
      continue;
    }
    for (const answer of saved) entries.push({ questionId: id, question: lookup(id), answer });
  }
  // Answers whose question is missing from the heard list still show up.
  for (const [id, saved] of byQuestion) {
    if (seen.has(id)) continue;
    for (const answer of saved) entries.push({ questionId: id, question: lookup(id), answer });
  }
  return entries;
}
