import { mapTranscriptToChoice, type Choice } from "./map-choice";

/** Reported confidence at or above this value may be accepted. */
export const DEFAULT_MIN_CONFIDENCE = 0.6;

/** Failed listens before the UI steers the runner to on-screen buttons. */
export const DEFAULT_MAX_VOICE_FAILURES = 3;

export type VoiceFailureReason =
  | "empty"
  | "out-of-vocab"
  | "low-confidence"
  | "no-speech"
  | "error";

export interface RecognitionAlternative {
  transcript: string;
  /** 0 means the engine did not report a confidence (common on Android Chrome). */
  confidence: number;
}

export interface DecideOptions {
  maxFailures?: number;
  minConfidence?: number;
}

export type VoiceDecision =
  | { action: "accept"; choice: Choice; transcript: string }
  | { action: "retry"; reason: VoiceFailureReason; failures: number }
  | { action: "fallback-buttons"; reason: VoiceFailureReason; failures: number };

/**
 * Chrome on Android often reports confidence 0 for every alternative when the
 * engine has no score. Treat non-positive / non-finite values as "unreported"
 * so a clear vocab hit is not discarded. A positive score below the threshold
 * is a real low-confidence result and must be retried.
 */
export function meetsConfidence(
  confidence: number,
  minConfidence: number = DEFAULT_MIN_CONFIDENCE,
): boolean {
  if (!Number.isFinite(confidence) || confidence <= 0) return true;
  return confidence >= minConfidence;
}

function failureDecision(
  reason: VoiceFailureReason,
  priorFailures: number,
  maxFailures: number,
): VoiceDecision {
  const failures = priorFailures + 1;
  if (failures >= maxFailures) {
    return { action: "fallback-buttons", reason, failures };
  }
  return { action: "retry", reason, failures };
}

function confidenceRank(confidence: number, minConfidence: number): number | null {
  if (!Number.isFinite(confidence) || confidence <= 0) return minConfidence;
  if (confidence < minConfidence) return null;
  return confidence;
}

/**
 * Pick an in-vocab alternative, or count a failure.
 * Out-of-vocab tops such as "see" or "be" are not accepted even when confident.
 */
export function decideFromAlternatives(
  alternatives: readonly RecognitionAlternative[],
  priorFailures: number,
  options: DecideOptions = {},
): VoiceDecision {
  const maxFailures = options.maxFailures ?? DEFAULT_MAX_VOICE_FAILURES;
  const minConfidence = options.minConfidence ?? DEFAULT_MIN_CONFIDENCE;

  let best: { choice: Choice; transcript: string; rank: number } | null = null;
  for (const alternative of alternatives) {
    const mapped = mapTranscriptToChoice(alternative.transcript);
    if (!mapped.ok) continue;
    const rank = confidenceRank(alternative.confidence, minConfidence);
    if (rank == null) continue;
    if (!best || rank > best.rank) {
      best = { choice: mapped.choice, transcript: alternative.transcript, rank };
    }
  }
  if (best) {
    return { action: "accept", choice: best.choice, transcript: best.transcript };
  }

  const top = alternatives[0];
  if (!top) return failureDecision("empty", priorFailures, maxFailures);
  const mappedTop = mapTranscriptToChoice(top.transcript);
  if (!mappedTop.ok) return failureDecision(mappedTop.reason, priorFailures, maxFailures);
  return failureDecision("low-confidence", priorFailures, maxFailures);
}

export function decideNoMatch(
  reason: Extract<VoiceFailureReason, "no-speech" | "error">,
  priorFailures: number,
  options: DecideOptions = {},
): VoiceDecision {
  const maxFailures = options.maxFailures ?? DEFAULT_MAX_VOICE_FAILURES;
  return failureDecision(reason, priorFailures, maxFailures);
}
