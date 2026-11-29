/**
 * Short tone played through the device output (including open-ear headphones)
 * so the runner knows the microphone is about to listen.
 */
export interface ListenCue {
  play(): Promise<void>;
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

export function createListenCue(context?: AudioContextLike): ListenCue {
  let ctx: AudioContextLike | null = context ?? null;

  return {
    async play() {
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
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime;
      osc.frequency.value = 880;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 200);
      });
    },
  };
}
