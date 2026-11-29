import type { Choice } from "../domain/types";

export type { Choice };

export type TranscriptMap =
  | { ok: true; choice: Choice }
  | { ok: false; reason: "empty" | "out-of-vocab" };

/**
 * Whole-utterance whitelist. Tokens are stored in the normalized form produced
 * by `normalizeTranscript` (NFKC, lowercase, hiragana→katakana, edge punctuation
 * removed). Everyday homophones that are not themselves an answer word — notably
 * "see" and "be" — are intentionally absent.
 */
const CHOICE_BY_TOKEN: ReadonlyMap<string, Choice> = new Map(
  (
    [
      ["a", "A"],
      ["ay", "A"],
      ["alpha", "A"],
      ["alfa", "A"],
      ["one", "A"],
      ["1", "A"],
      ["エー", "A"],
      ["エイ", "A"],
      ["エ", "A"],
      ["アルファ", "A"],
      ["ワン", "A"],
      ["b", "B"],
      ["bee", "B"],
      ["bravo", "B"],
      ["two", "B"],
      ["2", "B"],
      ["ビー", "B"],
      ["ビイ", "B"],
      ["ビ", "B"],
      ["ブラボー", "B"],
      ["ツー", "B"],
      ["トゥー", "B"],
      ["トゥ", "B"],
      ["c", "C"],
      ["cee", "C"],
      ["charlie", "C"],
      ["three", "C"],
      ["3", "C"],
      ["シー", "C"],
      ["シイ", "C"],
      ["シ", "C"],
      ["チャーリー", "C"],
      ["スリー", "C"],
    ] as const
  ).map(([token, choice]) => [token, choice]),
);

const EDGE_PUNCTUATION =
  /^[\s。、．，,.!！?？・「」『』()（）"'“”‘’…]+|[\s。、．，,.!！?？・「」『』()（）"'“”‘’…]+$/g;

function toKatakana(value: string): string {
  return value.replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60),
  );
}

/** Normalize one recognition transcript for whitelist lookup. */
export function normalizeTranscript(raw: string): string {
  const folded = toKatakana(raw.normalize("NFKC").trim().toLowerCase());
  const stripped = folded.replace(EDGE_PUNCTUATION, "").trim();
  const collapsed = stripped.replace(/[\s\u3000]+/g, " ");
  return collapsed.replace(/ー+/g, "ー");
}

/**
 * Map a speech transcript onto A/B/C using a constrained vocabulary.
 * The entire utterance must be one allowed token. SpeechGrammar is not used.
 */
export function mapTranscriptToChoice(transcript: string): TranscriptMap {
  const token = normalizeTranscript(transcript);
  if (token.length === 0) return { ok: false, reason: "empty" };
  const choice = CHOICE_BY_TOKEN.get(token);
  if (!choice) return { ok: false, reason: "out-of-vocab" };
  return { ok: true, choice };
}
