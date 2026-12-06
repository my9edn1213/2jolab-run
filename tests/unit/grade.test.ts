import { describe, expect, it } from "vitest";
import { gradeAnswer, summarizeScore } from "../../src/domain/grade";

describe("gradeAnswer", () => {
  it("marks a choice correct only when it matches the key", () => {
    expect(gradeAnswer("A", "A")).toBe(true);
    expect(gradeAnswer("C", "B")).toBe(false);
  });

  it("leaves an answer ungraded when the question has no key", () => {
    expect(gradeAnswer("B", null)).toBeNull();
  });
});

describe("summarizeScore", () => {
  it("scores graded answers and ignores ones without a key", () => {
    expect(summarizeScore([true, false, true, null])).toEqual({
      correct: 2,
      graded: 3,
      percentage: 67,
    });
  });

  it("returns no score when nothing can be graded", () => {
    expect(summarizeScore([])).toBeNull();
    expect(summarizeScore([null, null])).toBeNull();
  });
});
