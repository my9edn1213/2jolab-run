import { describe, expect, it } from "vitest";
import { createAudioPlayer } from "../../src/audio/player";

const Q1 = "https://example.test/q01.wav";
const Q2 = "https://example.test/q02.wav";

class FakeAudio {
  src = "";
  currentSrc = "";
  readyState = 0;
  paused = true;
  ended = false;
  currentTime = 0;
  playCalls = 0;
  private listeners: Record<string, Array<() => void>> = {};

  addEventListener(type: string, fn: () => void) {
    (this.listeners[type] ??= []).push(fn);
  }

  removeEventListener(type: string, fn: () => void) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((item) => item !== fn);
  }

  emit(type: string) {
    for (const fn of [...(this.listeners[type] ?? [])]) fn();
  }

  pause() {
    this.paused = true;
    this.emit("pause");
  }

  load() {
    // Leave readyState and currentSrc alone. A stale high readyState must
    // not count as the new clip being ready.
  }

  play() {
    this.playCalls += 1;
    this.paused = false;
    this.ended = false;
    this.emit("play");
    return Promise.resolve();
  }
}

function playerFor(audio: FakeAudio) {
  return createAudioPlayer(audio as unknown as HTMLAudioElement);
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("audio player source changes", () => {
  it("does not treat the previous clip as ready for the next URL", async () => {
    const audio = new FakeAudio();
    audio.src = Q1;
    audio.currentSrc = Q1;
    audio.readyState = 4;
    const player = playerFor(audio);

    let settled = false;
    const pending = player.load(Q2).then(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(false);

    audio.emit("canplaythrough");
    await flush();
    expect(settled).toBe(false);
    expect(audio.playCalls).toBe(0);

    audio.currentSrc = Q2;
    audio.readyState = 4;
    audio.emit("canplaythrough");
    await pending;
    expect(settled).toBe(true);
    expect(audio.playCalls).toBe(0);
  });

  it("pauses a clip that resumes without play()", async () => {
    const audio = new FakeAudio();
    audio.src = Q1;
    audio.currentSrc = Q1;
    audio.readyState = 4;
    const player = playerFor(audio);
    await player.load(Q1);
    await player.play();
    expect(player.isPlaying()).toBe(true);

    player.pause();
    expect(audio.paused).toBe(true);

    audio.paused = false;
    audio.currentTime = 0;
    audio.emit("play");
    await flush();

    expect(audio.paused).toBe(true);
    expect(player.isPlaying()).toBe(false);
    expect(audio.playCalls).toBe(1);
  });
});
