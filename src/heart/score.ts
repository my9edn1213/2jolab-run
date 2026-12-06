/** Fox formula. The settings screen defaults age to 44, so HRmax starts at 176. */
export const DEFAULT_AGE = 44;

/** Learning pace sits below a hard run: 60% of HRmax. */
export const TARGET_FRACTION = 0.6;

/**
 * Gaussian width as a fraction of HRmax.
 * score = 100 * exp(-1/2 * ((bpm - target) / sigma)^2)
 * with sigma = HRMAX_SIGMA_FRACTION * HRmax.
 * HRMAX_SIGMA_FRACTION = 0.15 / sqrt(2 * ln 2), so the score is 50
 * at target ± 15% of HRmax.
 */
export const HRMAX_SIGMA_FRACTION = 0.15 / Math.sqrt(2 * Math.LN2);

/** At or above this score the spoken cue calls the pace good. */
export const GOOD_SCORE = 70;

export function hrMaxFromAge(age: number): number {
  return 220 - age;
}

export function resolveHrMax(age: number, override: number | null): number {
  if (override != null && Number.isFinite(override) && override >= 80 && override <= 230) {
    return override;
  }
  const safeAge = Number.isFinite(age) ? Math.min(100, Math.max(10, Math.round(age))) : DEFAULT_AGE;
  return hrMaxFromAge(safeAge);
}

export function defaultTargetBpm(hrMax: number): number {
  return hrMax * TARGET_FRACTION;
}

export function fitScore(bpm: number, targetBpm: number, hrMax: number): number {
  const sigma = HRMAX_SIGMA_FRACTION * hrMax;
  if (!Number.isFinite(bpm) || !Number.isFinite(targetBpm) || !(sigma > 0)) return 0;
  const z = (bpm - targetBpm) / sigma;
  const raw = 100 * Math.exp(-0.5 * z * z);
  return Math.round(Math.min(100, Math.max(0, raw)));
}
