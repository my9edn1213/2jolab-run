import { defaultTargetBpm } from "./score";

/** Personal peak replaces the 60% guide only after this many graded HR answers. */
export const MIN_PERSONAL_ANSWERS = 30;

/** Heart-rate bins are 10 bpm wide. A bin needs at least this many answers. */
export const MIN_BIN_ANSWERS = 3;
export const BIN_WIDTH_BPM = 10;

export interface FitObservation {
  bpm: number;
  correct: boolean;
  responseTimeMs: number;
}

export interface FitTarget {
  source: "default" | "personal";
  targetBpm: number;
  sampleCount: number;
}

/**
 * Pick the heart-rate bin with the best accuracy. Equal accuracy prefers the
 * faster mean response. The target is that bin's mean bpm. Below 30 graded
 * answers, or if no bin is large enough, the default 60% guide stays.
 */
export function chooseFitTarget(
  hrMax: number,
  observations: readonly FitObservation[],
): FitTarget {
  const usable = observations.filter(
    (item) => Number.isFinite(item.bpm) && item.bpm > 0 && Number.isFinite(item.responseTimeMs),
  );
  const fallback = defaultTargetBpm(hrMax);
  if (usable.length < MIN_PERSONAL_ANSWERS) {
    return { source: "default", targetBpm: fallback, sampleCount: usable.length };
  }

  const bins = new Map<number, { bpmSum: number; n: number; correct: number; timeSum: number }>();
  for (const item of usable) {
    const key = Math.floor(item.bpm / BIN_WIDTH_BPM) * BIN_WIDTH_BPM;
    const bin = bins.get(key) ?? { bpmSum: 0, n: 0, correct: 0, timeSum: 0 };
    bin.bpmSum += item.bpm;
    bin.n += 1;
    bin.correct += item.correct ? 1 : 0;
    bin.timeSum += item.responseTimeMs;
    bins.set(key, bin);
  }

  let best: { meanBpm: number; accuracy: number; meanTime: number } | null = null;
  for (const bin of bins.values()) {
    if (bin.n < MIN_BIN_ANSWERS) continue;
    const accuracy = bin.correct / bin.n;
    const meanTime = bin.timeSum / bin.n;
    const meanBpm = bin.bpmSum / bin.n;
    const better =
      !best ||
      accuracy > best.accuracy + 1e-9 ||
      (Math.abs(accuracy - best.accuracy) <= 1e-9 && meanTime < best.meanTime);
    if (better) best = { meanBpm, accuracy, meanTime };
  }

  if (!best) {
    return { source: "default", targetBpm: fallback, sampleCount: usable.length };
  }
  return { source: "personal", targetBpm: best.meanBpm, sampleCount: usable.length };
}
