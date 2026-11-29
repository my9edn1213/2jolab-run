export interface AudioPlayer {
  load(url: string): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  getCurrentUrl(): string | null;
  isPlaying(): boolean;
  /** Fires when playback reaches the end, not when paused or reloaded. */
  onEnded(handler: () => void): () => void;
}

export function createAudioPlayer(
  audio: HTMLAudioElement = new Audio(),
): AudioPlayer {
  let currentUrl: string | null = null;
  let playing = false;
  const endedHandlers = new Set<() => void>();

  audio.addEventListener("ended", () => {
    playing = false;
    for (const handler of endedHandlers) handler();
  });
  audio.addEventListener("pause", () => {
    playing = false;
  });
  audio.addEventListener("play", () => {
    playing = true;
  });

  return {
    async load(url) {
      currentUrl = url;
      playing = false;
      audio.pause();
      audio.src = url;
      audio.load();
      await new Promise<void>((resolve, reject) => {
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error(`Failed to load audio: ${url}`));
        };
        const cleanup = () => {
          audio.removeEventListener("canplaythrough", onReady);
          audio.removeEventListener("error", onError);
        };
        if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
          resolve();
          return;
        }
        audio.addEventListener("canplaythrough", onReady, { once: true });
        audio.addEventListener("error", onError, { once: true });
      });
    },

    async play() {
      await audio.play();
      playing = true;
    },

    pause() {
      audio.pause();
      playing = false;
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
