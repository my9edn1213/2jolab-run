import type { DistanceStatus } from "../domain/types";

export interface GeoPoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  /** epoch ms */
  recordedAt: number;
}

export interface DistanceResult {
  meters: number | null;
  status: DistanceStatus;
}

export interface DistanceOptions {
  /** Readings less precise than this are dropped. */
  maxAccuracyMeters: number;
  /** A reading that implies a faster move than this is treated as a GPS jump and dropped. */
  maxSpeedMetersPerSecond: number;
  /** Steps shorter than this are standing-still noise and do not move the anchor. */
  minStepMeters: number;
}

export const DEFAULT_DISTANCE_OPTIONS: DistanceOptions = {
  maxAccuracyMeters: 30,
  maxSpeedMetersPerSecond: 12,
  minStepMeters: 3,
};

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance between two coordinates, in meters. */
export function haversineMeters(
  a: Pick<GeoPoint, "latitude" | "longitude">,
  b: Pick<GeoPoint, "latitude" | "longitude">,
): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

function usable(point: GeoPoint, options: DistanceOptions): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    Number.isFinite(point.accuracyMeters) &&
    Number.isFinite(point.recordedAt) &&
    Math.abs(point.latitude) <= 90 &&
    Math.abs(point.longitude) <= 180 &&
    point.accuracyMeters >= 0 &&
    point.accuracyMeters <= options.maxAccuracyMeters
  );
}

/**
 * Sum the distance along a track.
 * - Fewer than two usable readings: unmeasured (meters null).
 * - Some readings dropped for poor accuracy or an impossible jump: "partial".
 * - Otherwise: "measured".
 */
export function accumulateDistance(
  points: readonly GeoPoint[],
  options: Partial<DistanceOptions> = {},
): DistanceResult {
  const opts = { ...DEFAULT_DISTANCE_OPTIONS, ...options };
  let anchor: GeoPoint | null = null;
  let usableCount = 0;
  let dropped = 0;
  let meters = 0;

  for (const point of points) {
    if (!usable(point, opts)) {
      dropped += 1;
      continue;
    }
    usableCount += 1;
    if (!anchor) {
      anchor = point;
      continue;
    }
    const seconds = (point.recordedAt - anchor.recordedAt) / 1000;
    if (seconds <= 0) {
      dropped += 1;
      continue;
    }
    const step = haversineMeters(anchor, point);
    if (step / seconds > opts.maxSpeedMetersPerSecond) {
      dropped += 1;
      continue;
    }
    if (step < opts.minStepMeters) continue;
    meters += step;
    anchor = point;
  }

  if (usableCount < 2) return { meters: null, status: "unavailable" };
  return { meters, status: dropped > 0 ? "partial" : "measured" };
}

/** "1.23 km" from 1 km up, otherwise whole meters. */
export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}
