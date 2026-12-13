import type { DistanceResult, GeoPoint } from "./distance";
import { accumulateDistance } from "./distance";

export type TrackerState = "idle" | "waiting" | "tracking" | "denied" | "unavailable";

export interface DistanceTracker {
  /** Start watching. Never throws; a refusal or missing API just sets the state. */
  start(): void;
  stop(): void;
  getResult(): DistanceResult;
  getState(): TrackerState;
  /** Called after each reading or state change. */
  onChange(listener: () => void): void;
}

type GeolocationLike = Pick<Geolocation, "watchPosition" | "clearWatch">;

export function createDistanceTracker(
  geolocation: GeolocationLike | null | undefined = typeof navigator === "undefined"
    ? null
    : navigator.geolocation,
  now: () => number = () => Date.now(),
): DistanceTracker {
  let state: TrackerState = "idle";
  let watchId: number | null = null;
  let points: GeoPoint[] = [];
  let listener: (() => void) | null = null;

  const notify = () => {
    try {
      listener?.();
    } catch {
      // A broken listener must not stop the track.
    }
  };

  return {
    start() {
      this.stop();
      points = [];
      if (!geolocation) {
        state = "unavailable";
        notify();
        return;
      }
      state = "waiting";
      try {
        watchId = geolocation.watchPosition(
          (position) => {
            points.push({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracyMeters: position.coords.accuracy,
              recordedAt: Number.isFinite(position.timestamp) ? position.timestamp : now(),
            });
            state = "tracking";
            notify();
          },
          (error) => {
            // PERMISSION_DENIED = 1. Other errors (timeout, no fix) can recover on their own.
            if (error.code === 1) {
              state = "denied";
              if (watchId != null) geolocation.clearWatch(watchId);
              watchId = null;
              notify();
            } else if (state !== "tracking") {
              state = "waiting";
              notify();
            }
          },
          { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
        );
      } catch {
        state = "unavailable";
        watchId = null;
        notify();
      }
    },
    stop() {
      if (watchId != null && geolocation) {
        try {
          geolocation.clearWatch(watchId);
        } catch {
          // Nothing to clean up.
        }
      }
      watchId = null;
    },
    getResult() {
      return accumulateDistance(points);
    },
    getState() {
      return state;
    },
    onChange(next) {
      listener = next;
    },
  };
}

/** The line shown while a session runs. */
export function describeTracker(state: TrackerState, result: DistanceResult, formatted: string): string {
  switch (state) {
    case "denied":
      return "位置情報が許可されていないため、距離は測りません。学習はそのまま続けられます。";
    case "unavailable":
      return "このブラウザでは位置情報を使えないため、距離は測りません。";
    case "waiting":
      return "位置情報を待っています…";
    case "tracking":
      return result.meters == null ? "GPSで距離を計測中…" : `距離: ${formatted}（計測中）`;
    default:
      return "";
  }
}
