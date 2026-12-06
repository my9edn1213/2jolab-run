import { describe, expect, it } from "vitest";
import {
  completionRatioInputs,
  computeNextQuestionId,
  mergeHeardIntoProgress,
  resolveStartQuestionId,
} from "../../src/domain/progress";
import type { LearnerProgress, LearningContent, Question } from "../../src/domain/types";

const choices = { A: "one", B: "two", C: "three" };
const questions: Question[] = [
  { id: "q01", order: 0, audioUrl: "/a/1.wav", transcript: "A", choices, correctChoice: "A" },
  { id: "q02", order: 1, audioUrl: "/a/2.wav", transcript: "B", choices, correctChoice: "A" },
  { id: "q03", order: 2, audioUrl: "/a/3.wav", transcript: "C", choices, correctChoice: "A" },
];

describe("progress update rules", () => {
  it("merges heard IDs without duplicates on re-listen", () => {
    const existing: LearnerProgress = {
      contentId: "c1",
      nextQuestionId: "q02",
      completedQuestionIds: ["q01"],
      updatedAt: "2026-11-29T00:00:00.000Z",
    };
    const merged = mergeHeardIntoProgress(
      existing,
      "c1",
      ["q01", "q02"],
      questions,
      "2026-11-29T01:00:00.000Z",
    );
    expect(merged.completedQuestionIds).toEqual(["q01", "q02"]);
    expect(merged.nextQuestionId).toBe("q03");
    expect(merged.updatedAt).toBe("2026-11-29T01:00:00.000Z");
  });

  it("computes next cursor as first incomplete in order", () => {
    expect(computeNextQuestionId(questions, [])).toBe("q01");
    expect(computeNextQuestionId(questions, ["q01"])).toBe("q02");
    expect(computeNextQuestionId(questions, ["q01", "q02", "q03"])).toBeNull();
  });

  it("computes completion ratio inputs", () => {
    expect(completionRatioInputs(2, 5)).toEqual({
      uniqueCompletedCount: 2,
      totalQuestionCount: 5,
      completionRatio: 0.4,
    });
    expect(completionRatioInputs(0, 0).completionRatio).toBe(0);
  });

  it("resumes at the saved cursor and restarts when that cursor is gone", () => {
    const content: LearningContent = {
      id: "c1",
      title: "Part 2",
      part: "part2",
      items: [...questions].reverse(),
    };
    const progress: LearnerProgress = {
      contentId: "c1",
      nextQuestionId: "q03",
      completedQuestionIds: ["q01", "q02"],
      updatedAt: "2026-11-29T00:00:00.000Z",
    };

    expect(resolveStartQuestionId(content, null)).toBe("q01");
    expect(resolveStartQuestionId(content, progress)).toBe("q03");
    expect(resolveStartQuestionId(content, { ...progress, nextQuestionId: null })).toBe("q01");
    expect(resolveStartQuestionId(content, { ...progress, nextQuestionId: "missing" })).toBe(
      "q01",
    );
  });
});
