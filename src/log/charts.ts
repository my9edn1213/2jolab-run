import type { PracticeLogEntry } from "./practice-log";

/** Fixed heart-rate bands for the 進捗 chart, in bpm. */
export const HR_CHART_BANDS = [
  { id: "lt120", label: "<120", min: 0, max: 120 },
  { id: "120", label: "120–139", min: 120, max: 140 },
  { id: "140", label: "140–159", min: 140, max: 160 },
  { id: "160", label: "160+", min: 160, max: Infinity },
] as const;

export interface AccuracyBar {
  id: string;
  label: string;
  /** Graded answers in this bar. */
  count: number;
  correct: number;
  /** 0–100, or null when there are no graded answers. */
  accuracyPercent: number | null;
}

export interface HrBandChart {
  bars: AccuracyBar[];
  /** Graded answers that had a heart rate. */
  total: number;
  /** The band with the best accuracy, among bands with enough answers. Null without data. */
  bestId: string | null;
}

export interface DailyChart {
  bars: AccuracyBar[];
  total: number;
}

function graded(entries: readonly PracticeLogEntry[]): PracticeLogEntry[] {
  return entries.filter((entry) => entry.correct === true || entry.correct === false);
}

function percent(correct: number, count: number): number | null {
  return count === 0 ? null : Math.round((correct / count) * 100);
}

/**
 * Accuracy per heart-rate band. Only graded answers with a heart rate count.
 * The best band needs at least minForBest answers so one lucky answer does not win.
 */
export function accuracyByHrBand(entries: readonly PracticeLogEntry[], minForBest = 3): HrBandChart {
  const rows = graded(entries).filter(
    (entry) => typeof entry.heartRateBpm === "number" && Number.isFinite(entry.heartRateBpm) && entry.heartRateBpm > 0,
  );
  const bars: AccuracyBar[] = HR_CHART_BANDS.map((band) => {
    const inBand = rows.filter((entry) => entry.heartRateBpm! >= band.min && entry.heartRateBpm! < band.max);
    const correct = inBand.filter((entry) => entry.correct === true).length;
    return { id: band.id, label: band.label, count: inBand.length, correct, accuracyPercent: percent(correct, inBand.length) };
  });
  let best: AccuracyBar | null = null;
  for (const bar of bars) {
    if (bar.count < minForBest || bar.accuracyPercent == null) continue;
    if (!best || bar.accuracyPercent > best.accuracyPercent! || (bar.accuracyPercent === best.accuracyPercent && bar.count > best.count)) {
      best = bar;
    }
  }
  if (!best && rows.length > 0) {
    // Not enough answers anywhere yet: pick the band with the most answers, then accuracy.
    for (const bar of bars) {
      if (bar.count === 0) continue;
      if (!best || bar.count > best.count || (bar.count === best.count && bar.accuracyPercent! > best.accuracyPercent!)) best = bar;
    }
  }
  return { bars, total: rows.length, bestId: best?.id ?? null };
}

/** The local calendar day of a timestamp, as YYYY-MM-DD. */
export function localDayKey(timestamp: string): string | null {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-12-13" to "12/13". */
export function shortDayLabel(day: string): string {
  const [, month, date] = day.split("-");
  return `${Number(month)}/${Number(date)}`;
}

/** Accuracy for the most recent days that have graded answers, oldest first. */
export function dailyAccuracy(
  entries: readonly PracticeLogEntry[],
  options: { maxDays?: number; dayOf?: (timestamp: string) => string | null } = {},
): DailyChart {
  const maxDays = Math.max(1, options.maxDays ?? 14);
  const dayOf = options.dayOf ?? localDayKey;
  const byDay = new Map<string, { count: number; correct: number }>();
  for (const entry of graded(entries)) {
    const day = dayOf(entry.timestamp);
    if (!day) continue;
    const row = byDay.get(day) ?? { count: 0, correct: 0 };
    row.count += 1;
    if (entry.correct === true) row.correct += 1;
    byDay.set(day, row);
  }
  const days = [...byDay.keys()].sort().slice(-maxDays);
  const bars = days.map((day) => {
    const row = byDay.get(day)!;
    return { id: day, label: shortDayLabel(day), count: row.count, correct: row.correct, accuracyPercent: percent(row.correct, row.count) };
  });
  return { bars, total: bars.reduce((sum, bar) => sum + bar.count, 0) };
}
