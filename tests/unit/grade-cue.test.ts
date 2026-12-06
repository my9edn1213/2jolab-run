import { describe, expect, it } from "vitest";
import { createGradeCue, gradeCuePattern } from "../../src/audio/grade-cue";

describe("gradeCuePattern", () => {
  it("uses a short rising pattern for correct and a short falling one for incorrect", () => {
    const correct = gradeCuePattern(true);
    const incorrect = gradeCuePattern(false);
    expect(correct.map((note) => note.hz)).toEqual([523, 784]);
    expect(incorrect.map((note) => note.hz)).toEqual([349, 220]);
    const total = (notes: readonly { ms: number }[]) => notes.reduce((sum, note) => sum + note.ms, 0);
    expect(total(correct)).toBeLessThanOrEqual(250);
    expect(total(incorrect)).toBeLessThanOrEqual(250);
    expect(correct[1]!.hz).toBeGreaterThan(correct[0]!.hz);
    expect(incorrect[1]!.hz).toBeLessThan(incorrect[0]!.hz);
  });
});

describe("createGradeCue", () => {
  it("plays the correct pattern through the injected context", async () => {
    const frequencies: number[] = [];
    const ctx = {
      state: "running" as AudioContextState,
      currentTime: 0,
      destination: {} as AudioNode,
      async resume() {},
      createOscillator() {
        const osc = {
          frequency: {
            get value() {
              return 0;
            },
            set value(hz: number) {
              frequencies.push(hz);
            },
          },
          type: "sine",
          connect() {},
          start() {},
          stop() {},
        };
        return osc as unknown as OscillatorNode;
      },
      createGain() {
        return {
          gain: {
            setValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {},
        } as unknown as GainNode;
      },
    };
    await createGradeCue(ctx).play(false);
    expect(frequencies).toEqual([349, 220]);
  });
});
