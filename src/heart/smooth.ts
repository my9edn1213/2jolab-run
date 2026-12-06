export interface TimedBpm {
  atMs: number;
  bpm: number;
}

/** Mean of samples in the last `windowMs` (default 10 seconds). */
export function smoothHeartRate(
  samples: readonly TimedBpm[],
  nowMs: number,
  windowMs = 10_000,
): number | null {
  let sum = 0;
  let count = 0;
  for (const sample of samples) {
    const age = nowMs - sample.atMs;
    if (age < 0 || age > windowMs) continue;
    if (!Number.isFinite(sample.bpm) || sample.bpm <= 0) continue;
    sum += sample.bpm;
    count += 1;
  }
  if (count === 0) return null;
  return sum / count;
}
