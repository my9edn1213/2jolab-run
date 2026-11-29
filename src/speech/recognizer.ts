import type { RecognitionAlternative } from "./decide";

export type ListenOutcome =
  | { status: "result"; alternatives: RecognitionAlternative[] }
  | { status: "no-speech" }
  | { status: "not-allowed" }
  | { status: "unavailable" }
  | { status: "aborted" }
  | { status: "error"; message: string };

export interface SpeechRecognizer {
  isSupported(): boolean;
  listenOnce(options?: { signal?: AbortSignal }): Promise<ListenOutcome>;
  abort(): void;
}

interface RecognitionAlternativeLike {
  transcript?: string;
  confidence?: number;
}

interface RecognitionResultLike {
  readonly length: number;
  readonly isFinal?: boolean;
  [index: number]: RecognitionAlternativeLike | undefined;
}

interface RecognitionEventLike {
  readonly results: ArrayLike<RecognitionResultLike>;
}

interface RecognitionErrorLike {
  error?: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const DEFAULT_LANG = "ja-JP";

function defaultCtor(): SpeechRecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const host = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition;
}

function readAlternatives(event: RecognitionEventLike): RecognitionAlternative[] {
  const list = event.results;
  if (!list || list.length === 0) return [];
  const result = list[list.length - 1];
  if (!result || result.isFinal === false) return [];
  const alternatives: RecognitionAlternative[] = [];
  for (let i = 0; i < result.length; i += 1) {
    const alternative = result[i];
    if (!alternative) continue;
    const confidence =
      typeof alternative.confidence === "number" ? alternative.confidence : 0;
    alternatives.push({
      transcript: alternative.transcript ?? "",
      confidence,
    });
  }
  return alternatives;
}

/**
 * Chrome Web Speech adapter. Grammars are intentionally unused: support is poor,
 * so callers post-filter transcripts against the constrained vocabulary.
 */
export function createWebSpeechRecognizer(options?: {
  ctor?: SpeechRecognitionCtor;
  lang?: string;
}): SpeechRecognizer {
  const lang = options?.lang ?? DEFAULT_LANG;
  const resolveCtor = () => options?.ctor ?? defaultCtor();
  let active: SpeechRecognitionLike | null = null;

  return {
    isSupported() {
      return Boolean(resolveCtor());
    },

    abort() {
      const current = active;
      active = null;
      if (!current) return;
      try {
        current.abort();
      } catch {
        // Already stopped.
      }
    },

    listenOnce(listenOptions) {
      const signal = listenOptions?.signal;
      if (signal?.aborted) return Promise.resolve({ status: "aborted" });

      const Ctor = resolveCtor();
      if (!Ctor) return Promise.resolve({ status: "unavailable" });

      return new Promise((resolve) => {
        const recognition = new Ctor();
        active = recognition;
        recognition.lang = lang;
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.maxAlternatives = 5;

        let settled = false;
        const finish = (outcome: ListenOutcome) => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener("abort", onAbort);
          if (active === recognition) active = null;
          resolve(outcome);
        };

        const onAbort = () => {
          try {
            recognition.abort();
          } catch {
            // Already stopped.
          }
          finish({ status: "aborted" });
        };
        signal?.addEventListener("abort", onAbort, { once: true });

        recognition.onresult = (event) => {
          const alternatives = readAlternatives(event);
          if (alternatives.length === 0) return;
          finish({ status: "result", alternatives });
          try {
            recognition.abort();
          } catch {
            // The engine may already be stopping.
          }
        };

        recognition.onerror = (event) => {
          const code = event.error ?? "";
          if (code === "not-allowed" || code === "service-not-allowed") {
            finish({ status: "not-allowed" });
            return;
          }
          if (code === "no-speech") {
            finish({ status: "no-speech" });
            return;
          }
          if (code === "aborted") {
            finish({ status: "aborted" });
            return;
          }
          if (code === "audio-capture" || code === "language-not-supported") {
            finish({ status: "unavailable" });
            return;
          }
          finish({
            status: "error",
            message: event.message || code || "speech-error",
          });
        };

        recognition.onend = () => {
          finish({ status: "no-speech" });
        };

        try {
          recognition.start();
        } catch (err) {
          finish({
            status: "error",
            message: err instanceof Error ? err.message : "start-failed",
          });
        }
      });
    },
  };
}
