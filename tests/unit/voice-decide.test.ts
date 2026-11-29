import { describe, expect, it } from "vitest";
import {
  decideFromAlternatives,
  decideNoMatch,
  meetsConfidence,
} from "../../src/speech/decide";

describe("decideFromAlternatives", () => {
  it("accepts a confident in-vocab alternative", () => {
    expect(
      decideFromAlternatives([{ transcript: "bravo", confidence: 0.91 }], 0),
    ).toEqual({ action: "accept", choice: "B", transcript: "bravo" });
  });

  it("accepts unreported confidence (0) when the transcript is in vocab", () => {
    expect(meetsConfidence(0)).toBe(true);
    expect(
      decideFromAlternatives([{ transcript: "シー", confidence: 0 }], 0),
    ).toEqual({ action: "accept", choice: "C", transcript: "シー" });
  });

  it("retries a low reported confidence instead of accepting it", () => {
    expect(meetsConfidence(0.2)).toBe(false);
    expect(
      decideFromAlternatives([{ transcript: "A", confidence: 0.2 }], 0),
    ).toEqual({ action: "retry", reason: "low-confidence", failures: 1 });
  });

  it("retries see and be instead of mapping them", () => {
    expect(
      decideFromAlternatives([{ transcript: "see", confidence: 0.99 }], 0),
    ).toEqual({ action: "retry", reason: "out-of-vocab", failures: 1 });
    expect(
      decideFromAlternatives([{ transcript: "be", confidence: 0.99 }], 1),
    ).toEqual({ action: "retry", reason: "out-of-vocab", failures: 2 });
  });

  it("prefers an in-vocab alternative over a confident homophone", () => {
    expect(
      decideFromAlternatives(
        [
          { transcript: "see", confidence: 0.93 },
          { transcript: "c", confidence: 0.8 },
        ],
        0,
      ),
    ).toEqual({ action: "accept", choice: "C", transcript: "c" });
  });

  it("ignores a low-confidence in-vocab alternative buried under a homophone", () => {
    expect(
      decideFromAlternatives(
        [
          { transcript: "be", confidence: 0.9 },
          { transcript: "b", confidence: 0.2 },
        ],
        0,
      ),
    ).toEqual({ action: "retry", reason: "out-of-vocab", failures: 1 });
  });

  it("falls back to buttons after the failure budget is used", () => {
    expect(
      decideFromAlternatives([{ transcript: "こんにちは", confidence: 0.9 }], 2),
    ).toEqual({ action: "fallback-buttons", reason: "out-of-vocab", failures: 3 });
    expect(decideNoMatch("no-speech", 2)).toEqual({
      action: "fallback-buttons",
      reason: "no-speech",
      failures: 3,
    });
  });

  it("treats an empty result list as an empty failure", () => {
    expect(decideFromAlternatives([], 0)).toEqual({
      action: "retry",
      reason: "empty",
      failures: 1,
    });
  });
});
