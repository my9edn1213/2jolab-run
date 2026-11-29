import { describe, expect, it } from "vitest";
import { createWebSpeechRecognizer } from "../../src/speech/recognizer";

interface FakeRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  grammarsAssigned: boolean;
  onresult: ((event: unknown) => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function installFake(start: (recognition: FakeRecognition) => void) {
  class Fake {
    lang = "";
    continuous = true;
    interimResults = true;
    maxAlternatives = 1;
    grammarsAssigned = false;
    onresult: ((event: unknown) => void) | null = null;
    onerror: ((event: { error?: string; message?: string }) => void) | null = null;
    onend: (() => void) | null = null;

    set grammars(_value: unknown) {
      this.grammarsAssigned = true;
    }

    start(): void {
      start(this);
    }

    stop(): void {}

    abort(): void {
      this.onerror?.({ error: "aborted" });
      this.onend?.();
    }
  }

  return Fake;
}

describe("createWebSpeechRecognizer", () => {
  it("reports unavailable when the constructor is missing", async () => {
    const recognizer = createWebSpeechRecognizer();
    expect(recognizer.isSupported()).toBe(false);
    await expect(recognizer.listenOnce()).resolves.toEqual({ status: "unavailable" });
  });

  it("returns raw alternatives and does not install a speech grammar", async () => {
    const seen: { current: FakeRecognition | null } = { current: null };
    const Fake = installFake((recognition) => {
      seen.current = recognition;
      queueMicrotask(() => {
        recognition.onresult?.({
          results: [
            {
              isFinal: true,
              length: 2,
              0: { transcript: "see", confidence: 0.9 },
              1: { transcript: "シー", confidence: 0.4 },
            },
          ],
        });
        recognition.onend?.();
      });
    });
    const recognizer = createWebSpeechRecognizer({ ctor: Fake });
    const outcome = await recognizer.listenOnce();
    expect(outcome).toEqual({
      status: "result",
      alternatives: [
        { transcript: "see", confidence: 0.9 },
        { transcript: "シー", confidence: 0.4 },
      ],
    });
    expect(seen.current?.grammarsAssigned).toBe(false);
    expect(seen.current?.lang).toBe("ja-JP");
    expect(seen.current?.continuous).toBe(false);
    expect(seen.current?.interimResults).toBe(false);
    expect(seen.current?.maxAlternatives).toBeGreaterThan(1);
  });

  it("maps not-allowed to a denied outcome", async () => {
    const Fake = installFake((recognition) => {
      queueMicrotask(() => {
        recognition.onerror?.({ error: "not-allowed" });
      });
    });
    const recognizer = createWebSpeechRecognizer({ ctor: Fake });
    await expect(recognizer.listenOnce()).resolves.toEqual({ status: "not-allowed" });
  });

  it("aborts an in-flight listen", async () => {
    const Fake = installFake(() => {
      // Stay open until abort().
    });
    const recognizer = createWebSpeechRecognizer({ ctor: Fake });
    const pending = recognizer.listenOnce();
    recognizer.abort();
    await expect(pending).resolves.toEqual({ status: "aborted" });
  });
});
