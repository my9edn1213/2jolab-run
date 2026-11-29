import {
  decideFromAlternatives,
  decideNoMatch,
  DEFAULT_MAX_VOICE_FAILURES,
  DEFAULT_MIN_CONFIDENCE,
  type VoiceDecision,
  type VoiceFailureReason,
} from "./decide";
import type { Choice } from "./map-choice";
import type { SpeechRecognizer } from "./recognizer";

export interface VoiceAttemptInfo {
  phase: "listening" | "retry" | "fallback";
  failures: number;
  reason?: VoiceFailureReason;
}

export interface CollectOptions {
  maxFailures?: number;
  minConfidence?: number;
  signal?: AbortSignal;
  /** Audible cue. Failures here do not block recognition. */
  beforeListen?: () => Promise<void> | void;
  onAttempt?: (info: VoiceAttemptInfo) => void;
}

export type CollectResult =
  | { status: "accepted"; choice: Choice; transcript: string }
  | { status: "fallback"; failures: number; reason: VoiceFailureReason }
  | { status: "denied" }
  | { status: "unavailable" }
  | { status: "aborted" };

function applyDecision(
  decision: VoiceDecision,
  onAttempt: CollectOptions["onAttempt"],
): CollectResult | null {
  if (decision.action === "accept") {
    return {
      status: "accepted",
      choice: decision.choice,
      transcript: decision.transcript,
    };
  }
  if (decision.action === "fallback-buttons") {
    onAttempt?.({
      phase: "fallback",
      failures: decision.failures,
      reason: decision.reason,
    });
    return {
      status: "fallback",
      failures: decision.failures,
      reason: decision.reason,
    };
  }
  onAttempt?.({
    phase: "retry",
    failures: decision.failures,
    reason: decision.reason,
  });
  return null;
}

/**
 * Listen until a confident in-vocab choice, the mic is denied, or repeated
 * failures should hand the runner over to on-screen buttons.
 */
export async function collectVoiceChoice(
  recognizer: SpeechRecognizer,
  options: CollectOptions = {},
): Promise<CollectResult> {
  if (!recognizer.isSupported()) return { status: "unavailable" };

  const maxFailures = options.maxFailures ?? DEFAULT_MAX_VOICE_FAILURES;
  const minConfidence = options.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
  let failures = 0;
  let lastReason: VoiceFailureReason | undefined;

  while (failures < maxFailures) {
    if (options.signal?.aborted) return { status: "aborted" };
    options.onAttempt?.({ phase: "listening", failures, reason: lastReason });
    try {
      await options.beforeListen?.();
    } catch {
      // The cue is optional; recognition still proceeds.
    }
    if (options.signal?.aborted) return { status: "aborted" };

    const outcome = await recognizer.listenOnce({ signal: options.signal });
    if (options.signal?.aborted || outcome.status === "aborted") {
      return { status: "aborted" };
    }
    if (outcome.status === "not-allowed") return { status: "denied" };
    if (outcome.status === "unavailable") return { status: "unavailable" };

    const decision =
      outcome.status === "result"
        ? decideFromAlternatives(outcome.alternatives, failures, {
            maxFailures,
            minConfidence,
          })
        : decideNoMatch(outcome.status === "no-speech" ? "no-speech" : "error", failures, {
            maxFailures,
          });

    const settled = applyDecision(decision, options.onAttempt);
    if (settled) return settled;
    if (decision.action === "retry") {
      failures = decision.failures;
      lastReason = decision.reason;
    }
  }

  options.onAttempt?.({ phase: "fallback", failures, reason: "error" });
  return { status: "fallback", failures, reason: "error" };
}

function retryPhrase(reason: VoiceFailureReason | undefined): string {
  switch (reason) {
    case "low-confidence":
      return "はっきり聞き取れませんでした。";
    case "out-of-vocab":
      return "A / B / C 以外の言葉のようです。";
    case "empty":
    case "no-speech":
      return "音声を聞き取れませんでした。";
    case "error":
      return "音声認識に失敗しました。";
    default:
      return "";
  }
}

export function voiceAttemptMessage(info: VoiceAttemptInfo): string {
  const prompt = "エー、ビー、シーのどれかを言ってください。";
  if (info.phase === "listening") {
    const prefix = retryPhrase(info.reason);
    return prefix
      ? `${prefix}マイクで聞いています。${prompt}`
      : `マイクで聞いています。${prompt}`;
  }
  if (info.phase === "fallback") {
    return "うまく聞き取れませんでした。画面の大きな A / B / C ボタンを押すか、スキップしてください。";
  }
  const prefix = retryPhrase(info.reason);
  return `${prefix}もう一度、${prompt}`;
}
