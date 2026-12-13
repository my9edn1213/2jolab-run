import { applySpeed, DEFAULT_PLAYBACK_SPEED, normalizeSpeed } from "./speed";

export interface AudioPlayer {
  load(url: string): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  getCurrentUrl(): string | null;
  isPlaying(): boolean;
  /** Plays at this speed from now on, including clips loaded later. */
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  /** Moves back to the start of the loaded clip. Does not start playback. */
  rewind(): void;
  /** Fires when playback reaches the end, not when paused or reloaded. */
  onEnded(handler: () => void): () => void;
}

/** HTMLMediaElement.HAVE_FUTURE_DATA. Inlined so tests can run without DOM. */
const HAVE_FUTURE_DATA = 3;

function absoluteUrl(url: string): string {
  if (typeof location !== "undefined" && location.href) {
    try {
      return new URL(url, location.href).href;
    } catch {
      return url;
    }
  }
  return url;
}

function isLoadedSource(audio: HTMLAudioElement, url: string): boolean {
  const current = audio.currentSrc;
  if (!current) return false;
  return current === absoluteUrl(url) || current === url;
}

export function createAudioPlayer(audio: HTMLAudioElement = new Audio()): AudioPlayer {
  let currentUrl: string | null = null;
  let playing = false;
  let acceptPlay = false;
  let loadGeneration = 0;
  let rate: number = DEFAULT_PLAYBACK_SPEED;
  const endedHandlers = new Set<() => void>();

  const stopUnsolicited = () => {
    if (acceptPlay) return;
    playing = false;
    audio.pause();
  };

  audio.addEventListener("ended", () => {
    playing = false;
    acceptPlay = false;
    for (const handler of endedHandlers) handler();
  });
  audio.addEventListener("pause", () => {
    playing = false;
  });
  // A tap that releases the microphone can make Chrome on Android resume the
  // clip that just finished. Only a play() call from this player may start it.
  audio.addEventListener("play", () => {
    if (!acceptPlay) {
      stopUnsolicited();
      queueMicrotask(stopUnsolicited);
      return;
    }
    playing = true;
  });

  return {
    async load(url) {
      const generation = ++loadGeneration;
      currentUrl = url;
      acceptPlay = false;
      playing = false;
      audio.pause();

      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = (fn: () => void) => {
          if (settled || generation !== loadGeneration) return;
          settled = true;
          cleanup();
          fn();
        };
        const onReady = () => {
          if (!isLoadedSource(audio, url)) return;
          if (audio.readyState < HAVE_FUTURE_DATA) return;
          finish(resolve);
        };
        const onError = () => {
          finish(() => reject(new Error(`Failed to load audio: ${url}`)));
        };
        const cleanup = () => {
          audio.removeEventListener("canplaythrough", onReady);
          audio.removeEventListener("loadeddata", onReady);
          audio.removeEventListener("error", onError);
        };
        audio.addEventListener("canplaythrough", onReady);
        audio.addEventListener("loadeddata", onReady);
        audio.addEventListener("error", onError);
        audio.src = url;
        audio.load();
        // Loading a new source resets the rate in some browsers.
        applySpeed(audio, rate);
        onReady();
      });
    },

    async play() {
      acceptPlay = true;
      applySpeed(audio, rate);
      try {
        await audio.play();
        playing = true;
      } catch (err) {
        acceptPlay = false;
        playing = false;
        throw err;
      }
    },

    pause() {
      acceptPlay = false;
      playing = false;
      audio.pause();
    },

    setPlaybackRate(next) {
      rate = normalizeSpeed(next);
      applySpeed(audio, rate);
    },

    getPlaybackRate() {
      return rate;
    },

    rewind() {
      try {
        audio.currentTime = 0;
      } catch {
        // Nothing loaded yet.
      }
    },

    getCurrentUrl() {
      return currentUrl;
    },

    isPlaying() {
      return playing && !audio.paused;
    },

    onEnded(handler) {
      endedHandlers.add(handler);
      return () => {
        endedHandlers.delete(handler);
      };
    },
  };
}
