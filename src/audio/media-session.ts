/**
 * Earphone and lock-screen controls through the Media Session API.
 * Bluetooth earphone buttons (play/pause, next, previous) arrive here on Android Chrome.
 */

export type MediaControlAction = "play" | "pause" | "nexttrack" | "previoustrack";
export const MEDIA_CONTROL_ACTIONS: readonly MediaControlAction[] = ["play", "pause", "nexttrack", "previoustrack"];

export type MediaControlHandlers = Record<MediaControlAction, () => void>;

export interface MediaInfo {
  title: string;
  artist: string;
  album: string;
  artwork?: { src: string; sizes: string; type: string }[];
}

export type MediaPlaybackStateLike = "none" | "paused" | "playing";

/** The parts of navigator.mediaSession this app uses. */
export interface MediaSessionLike {
  metadata: unknown;
  playbackState: MediaPlaybackStateLike;
  setActionHandler(action: MediaControlAction, handler: (() => void) | null): void;
}

export interface MediaSessionEnv {
  mediaSession?: MediaSessionLike;
  /** Builds the metadata object. Defaults to the global MediaMetadata. */
  createMetadata?: (info: MediaInfo) => unknown;
}

export interface MediaControls {
  readonly supported: boolean;
  /** Registers the earphone buttons for a running session. */
  activate(handlers: MediaControlHandlers): void;
  /** Shows the current question on the lock screen and in the notification. */
  setInfo(info: MediaInfo): void;
  setPlaying(playing: boolean): void;
  /** Removes the handlers and clears what the system shows. Safe to call twice. */
  deactivate(): void;
  isActive(): boolean;
}

function defaultEnv(): MediaSessionEnv {
  const nav = typeof navigator === "undefined" ? undefined : (navigator as unknown as { mediaSession?: MediaSessionLike });
  const Meta = (globalThis as { MediaMetadata?: new (init: MediaInfo) => unknown }).MediaMetadata;
  return {
    mediaSession: nav?.mediaSession,
    createMetadata: Meta ? (info) => new Meta(info) : undefined,
  };
}

export function createMediaControls(env: MediaSessionEnv = defaultEnv()): MediaControls {
  const session = env.mediaSession;
  const supported = Boolean(session && typeof session.setActionHandler === "function");
  let active = false;
  let lastKey = "";

  const safely = (fn: () => void) => {
    if (!supported) return;
    try {
      fn();
    } catch {
      // A browser can refuse one action or field; the buttons on screen still work.
    }
  };

  return {
    supported,

    activate(handlers) {
      if (!supported) return;
      active = true;
      for (const action of MEDIA_CONTROL_ACTIONS) {
        safely(() => session!.setActionHandler(action, () => {
          if (active) handlers[action]();
        }));
      }
    },

    setInfo(info) {
      if (!supported || !active) return;
      const key = JSON.stringify(info);
      if (key === lastKey) return;
      lastKey = key;
      safely(() => {
        session!.metadata = env.createMetadata ? env.createMetadata(info) : info;
      });
    },

    setPlaying(playing) {
      if (!supported || !active) return;
      safely(() => {
        session!.playbackState = playing ? "playing" : "paused";
      });
    },

    deactivate() {
      if (!supported) return;
      const wasActive = active;
      active = false;
      lastKey = "";
      if (!wasActive) return;
      for (const action of MEDIA_CONTROL_ACTIONS) {
        safely(() => session!.setActionHandler(action, null));
      }
      safely(() => {
        session!.metadata = null;
      });
      safely(() => {
        session!.playbackState = "none";
      });
    },

    isActive() {
      return active;
    },
  };
}

/** Lock-screen text for a question: "Q26 · Meetings & Schedule". */
export function describeQuestionMedia(options: {
  promptLabel: string;
  packTitle: string | null;
  review: boolean;
  artworkBase?: string;
}): MediaInfo {
  const album = options.review ? "間違えた問題の復習" : options.packTitle ?? "Part 2";
  const base = options.artworkBase ?? "";
  return {
    title: options.packTitle ? `${options.promptLabel} · ${options.packTitle}` : options.promptLabel,
    artist: "2JoLab RUN English",
    album,
    artwork: [
      { src: `${base}icons/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}icons/icon-512.png`, sizes: "512x512", type: "image/png" },
    ],
  };
}
