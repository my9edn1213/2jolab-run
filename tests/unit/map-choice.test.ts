import { describe, expect, it } from "vitest";
import { mapTranscriptToChoice } from "../../src/speech/map-choice";

describe("mapTranscriptToChoice", () => {
  it("rejects an empty or punctuation-only transcript", () => {
    expect(mapTranscriptToChoice("")).toEqual({ ok: false, reason: "empty" });
    expect(mapTranscriptToChoice("   ")).toEqual({ ok: false, reason: "empty" });
    expect(mapTranscriptToChoice("…")).toEqual({ ok: false, reason: "empty" });
    expect(mapTranscriptToChoice("。")).toEqual({ ok: false, reason: "empty" });
  });

  it("does not map unrelated speech such as こんにちは", () => {
    expect(mapTranscriptToChoice("こんにちは")).toEqual({
      ok: false,
      reason: "out-of-vocab",
    });
    expect(mapTranscriptToChoice("こんにちは。")).toEqual({
      ok: false,
      reason: "out-of-vocab",
    });
  });

  it("does not map everyday homophones see and be", () => {
    expect(mapTranscriptToChoice("see")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("See")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("see.")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("sea")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("be")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("BE")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("to")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("too")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("tree")).toEqual({ ok: false, reason: "out-of-vocab" });
  });

  it("does not treat a longer phrase as a choice, even if it contains a letter", () => {
    expect(mapTranscriptToChoice("I see")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("be e")).toEqual({ ok: false, reason: "out-of-vocab" });
    expect(mapTranscriptToChoice("the answer is a")).toEqual({
      ok: false,
      reason: "out-of-vocab",
    });
  });

  it("maps A/B/C, letter names, NATO words, and digits", () => {
    expect(mapTranscriptToChoice("A")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("b")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("c.")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("bee")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("cee")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("alpha")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("Bravo")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("charlie")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("one")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("two")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("three")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("1")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("2")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("3")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("Ｂ")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("３")).toEqual({ ok: true, choice: "C" });
  });

  it("maps Japanese letter names and spoken variants", () => {
    expect(mapTranscriptToChoice("エー")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("えー")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("  ビー  ")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("びー。")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("シー")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("しー")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("アルファ")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("ブラボー")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("チャーリー")).toEqual({ ok: true, choice: "C" });
    expect(mapTranscriptToChoice("ワン")).toEqual({ ok: true, choice: "A" });
    expect(mapTranscriptToChoice("ツー")).toEqual({ ok: true, choice: "B" });
    expect(mapTranscriptToChoice("スリー")).toEqual({ ok: true, choice: "C" });
  });
});
