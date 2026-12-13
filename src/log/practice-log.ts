import type { Choice } from "../domain/types";

export const PRACTICE_LOG_KEY = "2jolab-run:practice-log";
export const PRACTICE_LOG_LIMIT = 5000;

export type PracticeInputMethod = "voice" | "tap";

export interface PracticeLogEntry {
  timestamp: string;
  sessionId: string;
  questionId: string;
  questionText: string;
  correctAnswer: Choice | null;
  userAnswer: Choice;
  inputMethod: PracticeInputMethod;
  correct: boolean | null;
  responseTimeMs: number;
  heartRateBpm: number | null;
  /** Filled when the session ends. Null until then, or when no heart rate was recorded. */
  sessionFitScore: number | null;
  /** Filled when the session ends. Null or missing when the distance was not measured (older rows omit it). */
  sessionDistanceMeters?: number | null;
}

export interface PracticeLogSummary {
  sessions: number;
  answers: number;
  accuracy: number | null;
}

const CSV_COLUMNS = [
  "timestamp",
  "sessionId",
  "questionId",
  "questionText",
  "correctAnswer",
  "userAnswer",
  "inputMethod",
  "correct",
  "responseTimeMs",
  "heartRateBpm",
  "sessionFitScore",
  "sessionDistanceMeters",
] as const;

function isChoice(value: unknown): value is Choice {
  return value === "A" || value === "B" || value === "C";
}

function isEntry(value: unknown): value is PracticeLogEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<PracticeLogEntry>;
  return (
    typeof row.timestamp === "string" &&
    typeof row.sessionId === "string" &&
    typeof row.questionId === "string" &&
    typeof row.questionText === "string" &&
    (row.correctAnswer == null || isChoice(row.correctAnswer)) &&
    isChoice(row.userAnswer) &&
    (row.inputMethod === "voice" || row.inputMethod === "tap") &&
    (row.correct === true || row.correct === false || row.correct == null) &&
    typeof row.responseTimeMs === "number" &&
    (row.heartRateBpm == null || typeof row.heartRateBpm === "number") &&
    (row.sessionFitScore == null || typeof row.sessionFitScore === "number") &&
    (row.sessionDistanceMeters == null || typeof row.sessionDistanceMeters === "number")
  );
}

function readRaw(storage: Storage): PracticeLogEntry[] {
  try {
    const text = storage.getItem(PRACTICE_LOG_KEY);
    if (!text) return [];
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isEntry);
  } catch {
    return [];
  }
}

function writeRaw(storage: Storage, entries: PracticeLogEntry[]): boolean {
  const payload = JSON.stringify(entries);
  try {
    storage.setItem(PRACTICE_LOG_KEY, payload);
    return true;
  } catch (err) {
    const quota =
      err instanceof Error &&
      (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (!quota) return false;
    const trimmed = entries.slice(-Math.floor(PRACTICE_LOG_LIMIT / 2));
    try {
      storage.setItem(PRACTICE_LOG_KEY, JSON.stringify(trimmed));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadPracticeLog(storage: Storage | null | undefined): PracticeLogEntry[] {
  if (!storage) return [];
  return readRaw(storage);
}

/** Append one answer. Returns false when storage is missing or still full after trimming. */
export function appendPracticeLog(
  entry: PracticeLogEntry,
  storage: Storage | null | undefined,
): boolean {
  if (!storage) return false;
  const next = [...readRaw(storage), entry].slice(-PRACTICE_LOG_LIMIT);
  return writeRaw(storage, next);
}

export function clearPracticeLog(storage: Storage | null | undefined): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(PRACTICE_LOG_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Write the session average fit score onto every row from that session. */
export function stampSessionFitScore(
  sessionId: string,
  sessionFitScore: number | null,
  storage: Storage | null | undefined,
): boolean {
  if (!storage) return false;
  const rows = readRaw(storage);
  let changed = false;
  const next = rows.map((row) => {
    if (row.sessionId !== sessionId || row.sessionFitScore === sessionFitScore) return row;
    changed = true;
    return { ...row, sessionFitScore };
  });
  if (!changed) return true;
  return writeRaw(storage, next);
}

/** Write the session distance (rounded to whole meters) onto every row from that session. */
export function stampSessionDistance(
  sessionId: string,
  distanceMeters: number | null,
  storage: Storage | null | undefined,
): boolean {
  if (!storage) return false;
  const value = distanceMeters == null ? null : Math.round(distanceMeters);
  const rows = readRaw(storage);
  let changed = false;
  const next = rows.map((row) => {
    if (row.sessionId !== sessionId || (row.sessionDistanceMeters ?? null) === value) return row;
    changed = true;
    return { ...row, sessionDistanceMeters: value };
  });
  if (!changed) return true;
  return writeRaw(storage, next);
}

export function summarizePracticeLog(entries: readonly PracticeLogEntry[]): PracticeLogSummary {
  const sessions = new Set(entries.map((row) => row.sessionId)).size;
  let graded = 0;
  let correct = 0;
  for (const row of entries) {
    if (row.correct == null) continue;
    graded += 1;
    if (row.correct) correct += 1;
  }
  return {
    sessions,
    answers: entries.length,
    accuracy: graded === 0 ? null : correct / graded,
  };
}

function csvCell(value: string | number | boolean | null | undefined): string {
  if (value == null) return "";
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** UTF-8 CSV with a leading BOM so Excel keeps Japanese text. */
export function practiceLogToCsv(entries: readonly PracticeLogEntry[]): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of entries) {
    lines.push(CSV_COLUMNS.map((column) => csvCell(row[column])).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function practiceLogToJson(entries: readonly PracticeLogEntry[]): string {
  return JSON.stringify(entries, null, 2);
}

export function practiceLogFilename(when: Date, extension: "json" | "csv"): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(when.getHours())}${pad(when.getMinutes())}`;
  return `2jolab-run-log-${stamp}.${extension}`;
}

export function downloadTextFile(filename: string, body: string, mime: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
