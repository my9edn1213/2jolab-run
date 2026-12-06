/**
 * Short tones so a runner can hear right and wrong without looking.
 * Correct rises. Incorrect falls. Neither matches the 880 Hz listen cue.
 * The whole cue stays under about a third of a second.
 */
export interface GradeCue {
  play(correct: boolean): Promise<void>;
}

export interface GradeNote {
  hz: number;
  ms: number;
}

export function gradeCuePattern(correct: boolean): readonly GradeNote[] {
  return correct
    ? [
        { hz: 523, ms: 80 },
        { hz: 784, ms: 120 },
      ]
    : [
        { hz: 349, ms: 80 },
        { hz: 220, ms: 140 },
      ];
}

interface AudioContextLike {
  state: AudioContextState;
  currentTime: number;
  destination: AudioNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
}

type AudioContextCtor = new () => AudioContextLike;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const host = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return host.AudioContext ?? host.webkitAudioContext;
}

const NOTE_GAP_SEC = 0.04;

export function createGradeCue(context?: AudioContextLike): GradeCue {
  let ctx: AudioContextLike | null = context ?? null;

  return {
    async play(correct) {
      const notes = gradeCuePattern(correct);
      const Ctor = ctx ? null : audioContextCtor();
      if (!ctx && Ctor) ctx = new Ctor();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          return;
        }
      }
      let when = ctx.currentTime;
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const dur = note.ms / 1000;
        osc.frequency.value = note.hz;
        osc.type = "sine";
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(0.07, when + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(when);
        osc.stop(when + dur);
        when += dur + NOTE_GAP_SEC;
      }
      const waitMs = notes.reduce((sum, note) => sum + note.ms, 0) + notes.length * 40;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, waitMs);
      });
    },
  };
}
