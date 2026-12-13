/** Playback speeds offered in the app. 1.0 is the recorded speed. */
export const PLAYBACK_SPEEDS = [0.85, 1, 1.15, 1.25] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];
export const DEFAULT_PLAYBACK_SPEED: PlaybackSpeed = 1;
const STORAGE_KEY = "2jolab-run:playback-speed";

/** The closest offered speed, or 1.0 for anything that is not a usable number. */
export function normalizeSpeed(value: unknown): PlaybackSpeed {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_PLAYBACK_SPEED;
  return PLAYBACK_SPEEDS.find((speed) => Math.abs(speed - n) < 0.001) ?? DEFAULT_PLAYBACK_SPEED;
}

export function formatSpeed(speed: number): string {
  return speed === 1 ? "1.0x" : `${speed}x`;
}

function source(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadPlaybackSpeed(storage?: Storage | null): PlaybackSpeed {
  try {
    const text = source(storage)?.getItem(STORAGE_KEY);
    return text == null ? DEFAULT_PLAYBACK_SPEED : normalizeSpeed(text);
  } catch {
    return DEFAULT_PLAYBACK_SPEED;
  }
}

export function savePlaybackSpeed(speed: number, storage?: Storage | null): void {
  try {
    source(storage)?.setItem(STORAGE_KEY, String(normalizeSpeed(speed)));
  } catch {
    // Private mode: the speed lasts until reload.
  }
}

/** What applySpeed touches on an audio element. */
export interface RateTarget {
  playbackRate: number;
  defaultPlaybackRate?: number;
  preservesPitch?: boolean;
}

/** Sets the rate and keeps the voice at its normal pitch where the browser allows it. */
export function applySpeed(audio: RateTarget, speed: number): void {
  const rate = normalizeSpeed(speed);
  try {
    if ("defaultPlaybackRate" in audio) audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    if ("preservesPitch" in audio) audio.preservesPitch = true;
  } catch {
    // Some browsers refuse a rate while nothing is loaded; the next load applies it.
  }
}
