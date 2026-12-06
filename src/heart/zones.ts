export type HrZone = "easy" | "learn" | "high" | "hard";

export const ZONE_LABEL: Record<HrZone, string> = {
  easy: "らく（50%未満）",
  learn: "学習向け（50–70%）",
  high: "高め（70–85%）",
  hard: "きつい（85%以上）",
};

export function zoneForBpm(bpm: number, hrMax: number): HrZone {
  if (!(hrMax > 0)) return "learn";
  const ratio = bpm / hrMax;
  if (ratio < 0.5) return "easy";
  if (ratio < 0.7) return "learn";
  if (ratio < 0.85) return "high";
  return "hard";
}

export interface ZoneTimes {
  easy: number;
  learn: number;
  high: number;
  hard: number;
}

const EMPTY_ZONES = (): ZoneTimes => ({ easy: 0, learn: 0, high: 0, hard: 0 });

/**
 * Time spent in each zone, in milliseconds. Each sample owns the gap until
 * the next sample, capped at 15 seconds so a dropped connection does not
 * invent a long stretch.
 */
export function timeInZones(
  samples: readonly { atMs: number; bpm: number }[],
  hrMax: number,
): ZoneTimes {
  const zones = EMPTY_ZONES();
  const sorted = [...samples].sort((a, b) => a.atMs - b.atMs);
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const current = sorted[i];
    const next = sorted[i + 1];
    if (!current || !next) continue;
    const gap = Math.min(15_000, Math.max(0, next.atMs - current.atMs));
    zones[zoneForBpm(current.bpm, hrMax)] += gap;
  }
  return zones;
}

export interface AccuracyBand {
  fromBpm: number;
  count: number;
  correct: number;
  accuracy: number;
}

export function accuracyByBand(
  answers: readonly { bpm: number; correct: boolean }[],
  width = 10,
): AccuracyBand[] {
  const bins = new Map<number, { count: number; correct: number }>();
  for (const answer of answers) {
    if (!Number.isFinite(answer.bpm) || answer.bpm <= 0) continue;
    const from = Math.floor(answer.bpm / width) * width;
    const bin = bins.get(from) ?? { count: 0, correct: 0 };
    bin.count += 1;
    bin.correct += answer.correct ? 1 : 0;
    bins.set(from, bin);
  }
  return [...bins.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([fromBpm, bin]) => ({
      fromBpm,
      count: bin.count,
      correct: bin.correct,
      accuracy: bin.count === 0 ? 0 : bin.correct / bin.count,
    }));
}
