import { MIN_PERSONAL_ANSWERS, type FitTarget } from "./personalize";

export interface TargetInfo {
  source: FitTarget["source"];
  bpm: number;
  /** "標準ガイド（最大心拍の60%）" or "あなたの帯". */
  kindLabel: string;
  /** One or two sentences that say why this target is in use. */
  detail: string;
  /** Graded heart-rate answers counted toward the personal band. */
  sampleCount: number;
  /** False when there is nothing to reset: the guide is in use and no answers are counted. */
  canReset: boolean;
}

/** Words for the target in use, for the settings screen. */
export function describeFitTarget(target: FitTarget): TargetInfo {
  const n = target.sampleCount;
  const bpm = Math.round(target.targetBpm);
  if (target.source === "personal") {
    return {
      source: "personal",
      bpm,
      kindLabel: "あなたの帯",
      detail: `心拍つきの解答 ${n}問のうち、いちばん正答率が高かった10 bpm帯から決めました。`,
      sampleCount: n,
      canReset: true,
    };
  }
  const detail =
    n < MIN_PERSONAL_ANSWERS
      ? `心拍つきの解答 ${n}/${MIN_PERSONAL_ANSWERS}問。あと${MIN_PERSONAL_ANSWERS - n}問で、あなたに合う帯を探し始めます。`
      : `心拍つきの解答は${n}問ありますが、決められるだけ解答が集まった帯がまだありません。`;
  return {
    source: "default",
    bpm,
    kindLabel: "標準ガイド（最大心拍の60%）",
    detail,
    sampleCount: n,
    canReset: n > 0,
  };
}

/** True when an answer was saved at or after the reset time. A null reset keeps every answer. */
export function answeredSinceReset(answeredAt: string, resetAt: string | null): boolean {
  if (!resetAt) return true;
  const answered = Date.parse(answeredAt);
  const reset = Date.parse(resetAt);
  if (!Number.isFinite(answered) || !Number.isFinite(reset)) return true;
  return answered >= reset;
}
