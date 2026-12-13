import { describe, expect, it } from "vitest";
import { buildReview } from "../../src/domain/review";
import type { LearningContent, QuestionAnswer } from "../../src/domain/types";

const choices = { A: "one", B: "two", C: "three" };
const content: LearningContent = {
  id: "c1",
  title: "T",
  part: "part2",
  items: ["q01", "q02", "q03"].map((id, order) => ({
    id,
    order,
    audioUrl: `audio/${id}.wav`,
    transcript: `Question ${id}`,
    choices,
    correctChoice: "A" as const,
  })),
};

function answer(questionId: string, at: string, choice: "A" | "B" | "C" = "A"): QuestionAnswer {
  return {
    id: `a-${questionId}-${at}`,
    sessionId: "s1",
    questionId,
    choice,
    inputMethod: "button",
    answeredAt: `2026-12-13T00:0${at}:00.000Z`,
  };
}

describe("buildReview", () => {
  it("lists every heard question in order and marks unanswered ones as skips", () => {
    const review = buildReview(["q01", "q02", "q03"], [answer("q03", "3", "B"), answer("q01", "1")], content);
    expect(review.map((entry) => [entry.questionId, entry.answer?.choice ?? "skip"])).toEqual([
      ["q01", "A"],
      ["q02", "skip"],
      ["q03", "B"],
    ]);
    expect(review[1]?.question?.transcript).toBe("Question q02");
  });

  it("keeps a skipped question whose id is no longer in the content", () => {
    const review = buildReview(["gone"], [], content);
    expect(review).toEqual([{ questionId: "gone", question: null, answer: null }]);
  });

  it("returns nothing when nothing was heard", () => {
    expect(buildReview([], [], content)).toEqual([]);
  });

  it("does not drop an answer whose question is missing from the heard list", () => {
    const review = buildReview(["q01"], [answer("q02", "2")], content);
    expect(review.map((entry) => entry.questionId)).toEqual(["q01", "q02"]);
    expect(review[0]?.answer).toBeNull();
  });

  it("shows each heard question once even if its id repeats", () => {
    expect(buildReview(["q01", "q01"], [], content)).toHaveLength(1);
  });
});
