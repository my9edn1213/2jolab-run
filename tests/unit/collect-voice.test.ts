import { describe, expect, it } from "vitest";
import { collectVoiceChoice, voiceAttemptMessage } from "../../src/speech/collect";
import type { ListenOutcome, SpeechRecognizer } from "../../src/speech/recognizer";

function scripted(outcomes: ListenOutcome[]): SpeechRecognizer & { calls: number } {
  let index = 0;
  const recognizer: SpeechRecognizer & { calls: number } = {
    calls: 0,
    isSupported: () => true,
    abort() {},
    async listenOnce() {
      recognizer.calls += 1;
      return outcomes[index++] ?? { status: "no-speech" };
    },
  };
  return recognizer;
}

describe("collectVoiceChoice", () => {
  it("accepts the first confident in-vocab result", async () => {
    const recognizer = scripted([
      { status: "result", alternatives: [{ transcript: "alpha", confidence: 0.9 }] },
    ]);
    const result = await collectVoiceChoice(recognizer);
    expect(result).toEqual({ status: "accepted", choice: "A", transcript: "alpha" });
    expect(recognizer.calls).toBe(1);
  });

  it("retries out-of-vocab speech, then accepts a later choice", async () => {
    const recognizer = scripted([
      { status: "result", alternatives: [{ transcript: "see", confidence: 0.95 }] },
      { status: "result", alternatives: [{ transcript: "be", confidence: 0.95 }] },
      { status: "result", alternatives: [{ transcript: "エー", confidence: 0 }] },
    ]);
    const phases: string[] = [];
    const result = await collectVoiceChoice(recognizer, {
      onAttempt: (info) => phases.push(info.phase),
    });
    expect(result).toEqual({ status: "accepted", choice: "A", transcript: "エー" });
    expect(recognizer.calls).toBe(3);
    expect(phases).toContain("retry");
  });

  it("stops after several failures and asks for buttons", async () => {
    const recognizer = scripted([
      { status: "result", alternatives: [{ transcript: "こんにちは", confidence: 0.8 }] },
      { status: "no-speech" },
      { status: "result", alternatives: [{ transcript: "", confidence: 0.4 }] },
    ]);
    const result = await collectVoiceChoice(recognizer);
    expect(result).toEqual({ status: "fallback", failures: 3, reason: "empty" });
    expect(recognizer.calls).toBe(3);
  });

  it("returns denied without retrying when the microphone is blocked", async () => {
    const recognizer = scripted([{ status: "not-allowed" }]);
    await expect(collectVoiceChoice(recognizer)).resolves.toEqual({ status: "denied" });
    expect(recognizer.calls).toBe(1);
  });

  it("does not listen when recognition is unavailable", async () => {
    const recognizer = scripted([]);
    recognizer.isSupported = () => false;
    await expect(collectVoiceChoice(recognizer)).resolves.toEqual({ status: "unavailable" });
    expect(recognizer.calls).toBe(0);
  });

  it("stops when the caller aborts", async () => {
    const controller = new AbortController();
    const recognizer: SpeechRecognizer = {
      isSupported: () => true,
      abort() {},
      async listenOnce() {
        controller.abort();
        return { status: "aborted" };
      },
    };
    await expect(
      collectVoiceChoice(recognizer, { signal: controller.signal }),
    ).resolves.toEqual({ status: "aborted" });
  });

  it("does not call the recognizer when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const recognizer = scripted([
      { status: "result", alternatives: [{ transcript: "A", confidence: 1 }] },
    ]);
    await expect(
      collectVoiceChoice(recognizer, { signal: controller.signal }),
    ).resolves.toEqual({ status: "aborted" });
    expect(recognizer.calls).toBe(0);
  });
});

describe("voiceAttemptMessage", () => {
  it("tells the runner the mic is listening, then steers them to buttons", () => {
    expect(
      voiceAttemptMessage({ phase: "listening", failures: 0 }),
    ).toContain("マイクで聞いています");
    expect(
      voiceAttemptMessage({ phase: "retry", failures: 1, reason: "out-of-vocab" }),
    ).toContain("エー、ビー、シー");
    const fallback = voiceAttemptMessage({
      phase: "fallback",
      failures: 3,
      reason: "out-of-vocab",
    });
    expect(fallback).toContain("A / B / C");
    expect(fallback).toContain("スキップ");
  });
});
