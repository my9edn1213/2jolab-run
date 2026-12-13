import { describe, expect, it } from "vitest";
import {
  DEFAULT_PLAYBACK_SPEED,
  PLAYBACK_SPEEDS,
  applySpeed,
  formatSpeed,
  loadPlaybackSpeed,
  normalizeSpeed,
  savePlaybackSpeed,
} from "../../src/audio/speed";
import { createAudioPlayer } from "../../src/audio/player";
import { renderHome, type HomeViewModel } from "../../src/app/views/home";
import { renderSession } from "../../src/app/views/session";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  } as Storage;
}

class FakeAudio {
  src = "";
  currentSrc = "";
  readyState = 0;
  paused = true;
  currentTime = 7;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preservesPitch = false;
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
    // A new source resets the rate, like Chrome does.
    this.playbackRate = this.defaultPlaybackRate = 1;
    this.currentSrc = this.src;
    this.readyState = 4;
  }
  play() {
    this.paused = false;
    this.emit("play");
    return Promise.resolve();
  }
}

function recordingMount() {
  const listeners = new Map<string, (event?: unknown) => void>();
  const el = {
    innerHTML: "",
    querySelector(selector: string) {
      return {
        addEventListener(_event: string, fn: (event?: unknown) => void) {
          listeners.set(selector, fn);
        },
      };
    },
  } as unknown as HTMLElement;
  return { el, listeners };
}

describe("playback speed setting", () => {
  it("offers 0.85x, 1.0x, 1.15x and 1.25x with 1.0x as the default", () => {
    expect([...PLAYBACK_SPEEDS]).toEqual([0.85, 1, 1.15, 1.25]);
    expect(DEFAULT_PLAYBACK_SPEED).toBe(1);
    expect(PLAYBACK_SPEEDS.map(formatSpeed)).toEqual(["0.85x", "1.0x", "1.15x", "1.25x"]);
  });

  it("remembers the chosen speed and ignores anything it does not offer", () => {
    const storage = memoryStorage();
    expect(loadPlaybackSpeed(storage)).toBe(1);
    savePlaybackSpeed(1.15, storage);
    expect(loadPlaybackSpeed(storage)).toBe(1.15);
    savePlaybackSpeed(0.85, storage);
    expect(loadPlaybackSpeed(storage)).toBe(0.85);
    storage.setItem("2jolab-run:playback-speed", "3");
    expect(loadPlaybackSpeed(storage)).toBe(1);
    storage.setItem("2jolab-run:playback-speed", "abc");
    expect(loadPlaybackSpeed(storage)).toBe(1);
    expect(loadPlaybackSpeed(null)).toBe(1);
    expect(normalizeSpeed("1.25")).toBe(1.25);
    expect(normalizeSpeed(-1)).toBe(1);
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
    } as unknown as Storage;
    expect(loadPlaybackSpeed(broken)).toBe(1);
    expect(() => savePlaybackSpeed(1.25, broken)).not.toThrow();
  });

  it("sets the rate and keeps the pitch", () => {
    const audio = { playbackRate: 1, defaultPlaybackRate: 1, preservesPitch: false };
    applySpeed(audio, 1.25);
    expect(audio).toEqual({ playbackRate: 1.25, defaultPlaybackRate: 1.25, preservesPitch: true });
    const plain: { playbackRate: number } = { playbackRate: 1 };
    applySpeed(plain, 0.85);
    expect(plain).toEqual({ playbackRate: 0.85 });
  });
});

describe("player speed", () => {
  it("applies a change right away and again after each new question loads", async () => {
    const audio = new FakeAudio();
    const player = createAudioPlayer(audio as unknown as HTMLAudioElement);
    player.setPlaybackRate(1.15);
    expect(audio.playbackRate).toBe(1.15);
    expect(audio.preservesPitch).toBe(true);
    expect(player.getPlaybackRate()).toBe(1.15);
    await player.load("https://example.test/q26.mp3");
    expect(audio.playbackRate).toBe(1.15);
    await player.play();
    expect(audio.playbackRate).toBe(1.15);
    player.setPlaybackRate(0.85);
    expect(audio.playbackRate).toBe(0.85);
    await player.load("https://example.test/q27.mp3");
    expect(audio.playbackRate).toBe(0.85);
    expect(audio.defaultPlaybackRate).toBe(0.85);
  });

  it("rewinds to the start of the question", () => {
    const audio = new FakeAudio();
    const player = createAudioPlayer(audio as unknown as HTMLAudioElement);
    player.rewind();
    expect(audio.currentTime).toBe(0);
  });
});

describe("speed controls on screen", () => {
  const homeModel: HomeViewModel = {
    content: null,
    progress: null,
    cacheReady: false,
    cacheProgress: { ready: 0, total: 0 },
    cacheMessage: "",
    preparing: false,
    error: null,
    playbackSpeed: 1.15,
    mediaControlsSupported: true,
  };
  const homeHandlers = { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} };

  it("shows a speed selector on home with the saved speed selected", () => {
    const { el, listeners } = recordingMount();
    const picked: number[] = [];
    renderHome(el, homeModel, { ...homeHandlers, onSpeedChange: (speed) => picked.push(speed) });
    expect(el.innerHTML).toContain("再生速度");
    expect(el.innerHTML).toContain('<option value="1.15" selected>1.15x</option>');
    expect(el.innerHTML).toContain('<option value="1" >1.0x</option>');
    listeners.get('[data-field="speed"]')!({ target: { value: "1.25" } });
    expect(picked).toEqual([1.25]);
  });

  it("explains the earphone buttons, or says the browser lacks them", () => {
    const on = recordingMount();
    renderHome(on.el, homeModel, homeHandlers);
    expect(on.el.innerHTML).toContain("イヤホンで操作");
    expect(on.el.innerHTML).toContain("次へ＝スキップ");
    const off = recordingMount();
    renderHome(off.el, { ...homeModel, mediaControlsSupported: false }, homeHandlers);
    expect(off.el.innerHTML).toContain("対応していません");
    const none = recordingMount();
    renderHome(none.el, { ...homeModel, mediaControlsSupported: undefined, playbackSpeed: undefined }, homeHandlers);
    expect(none.el.innerHTML).not.toContain("イヤホンで操作");
    expect(none.el.innerHTML).not.toContain("再生速度");
  });

  it("shows four speed buttons in the session and reports a tap", () => {
    const { el, listeners } = recordingMount();
    const picked: number[] = [];
    renderSession(
      el,
      { session: null, current: null, playing: true, listening: false, message: "", playbackSpeed: 0.85 },
      { onPlay() {}, onPause() {}, onChoice() {}, onSkip() {}, onEnd() {}, onSpeedChange: (speed) => picked.push(speed) },
    );
    expect(el.innerHTML.match(/data-speed=/g)).toHaveLength(4);
    expect(el.innerHTML).toContain('btn btn-speed is-on" data-speed="0.85" aria-pressed="true"');
    expect(el.innerHTML).toContain('data-speed="1.25" aria-pressed="false"');
    listeners.get('[data-speed="1.15"]')!();
    expect(picked).toEqual([1.15]);
  });
});
