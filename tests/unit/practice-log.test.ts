import { describe, expect, it } from "vitest";
import {
  PRACTICE_LOG_KEY,
  PRACTICE_LOG_LIMIT,
  appendPracticeLog,
  clearPracticeLog,
  loadPracticeLog,
  practiceLogFilename,
  practiceLogToCsv,
  stampSessionDistance,
  stampSessionFitScore,
  summarizePracticeLog,
  type PracticeLogEntry,
} from "../../src/log/practice-log";

function entry(partial: Partial<PracticeLogEntry> = {}): PracticeLogEntry {
  return {
    timestamp: "2026-12-08T01:02:03.000Z",
    sessionId: "s1",
    questionId: "q01",
    questionText: "Where is the station?",
    correctAnswer: "A",
    userAnswer: "B",
    inputMethod: "tap",
    correct: false,
    responseTimeMs: 1200,
    heartRateBpm: 106,
    sessionFitScore: null,
    ...partial,
  };
}

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe("practice log storage", () => {
  it("appends an answer and summarizes sessions and accuracy", () => {
    const storage = memory();
    expect(appendPracticeLog(entry(), storage)).toBe(true);
    expect(
      appendPracticeLog(
        entry({
          sessionId: "s1",
          questionId: "q02",
          userAnswer: "A",
          correct: true,
          inputMethod: "voice",
          heartRateBpm: null,
        }),
        storage,
      ),
    ).toBe(true);
    expect(appendPracticeLog(entry({ sessionId: "s2", correct: true }), storage)).toBe(true);

    const rows = loadPracticeLog(storage);
    expect(rows).toHaveLength(3);
    expect(summarizePracticeLog(rows)).toEqual({
      sessions: 2,
      answers: 3,
      accuracy: 2 / 3,
    });
  });

  it("keeps only the newest 5000 entries", () => {
    const storage = memory();
    const seeded = Array.from({ length: PRACTICE_LOG_LIMIT }, (_, index) =>
      entry({ questionId: `q${index}` }),
    );
    storage.setItem(PRACTICE_LOG_KEY, JSON.stringify(seeded));
    expect(appendPracticeLog(entry({ questionId: "newest" }), storage)).toBe(true);
    const rows = loadPracticeLog(storage);
    expect(rows).toHaveLength(PRACTICE_LOG_LIMIT);
    expect(rows[0]?.questionId).toBe("q1");
    expect(rows.at(-1)?.questionId).toBe("newest");
  });

  it("returns false and keeps the previous log when storage throws", () => {
    const storage = memory();
    appendPracticeLog(entry({ questionId: "kept" }), storage);
    storage.setItem = () => {
      throw new Error("blocked");
    };
    expect(appendPracticeLog(entry({ questionId: "lost" }), storage)).toBe(false);
    expect(loadPracticeLog(null)).toEqual([]);
    expect(appendPracticeLog(entry(), null)).toBe(false);
  });

  it("stamps the session fit score when the session ends", () => {
    const storage = memory();
    appendPracticeLog(entry({ sessionId: "s1" }), storage);
    appendPracticeLog(entry({ sessionId: "s2", questionId: "other" }), storage);
    expect(stampSessionFitScore("s1", 82, storage)).toBe(true);
    const rows = loadPracticeLog(storage);
    expect(rows.find((row) => row.sessionId === "s1")?.sessionFitScore).toBe(82);
    expect(rows.find((row) => row.sessionId === "s2")?.sessionFitScore).toBeNull();
  });

  it("stamps the session distance and leaves older rows readable", () => {
    const storage = memory();
    appendPracticeLog(entry({ sessionId: "s1" }), storage);
    appendPracticeLog(entry({ sessionId: "s2", questionId: "other" }), storage);
    expect(stampSessionDistance("s1", 1234.6, storage)).toBe(true);
    const rows = loadPracticeLog(storage);
    expect(rows.find((row) => row.sessionId === "s1")?.sessionDistanceMeters).toBe(1235);
    expect(rows.find((row) => row.sessionId === "s2")?.sessionDistanceMeters).toBeUndefined();
    const csv = practiceLogToCsv(rows);
    expect(csv).toContain("sessionFitScore,sessionDistanceMeters");
    expect(csv).toContain(",1235");
    expect(stampSessionDistance("s1", null, storage)).toBe(true);
    expect(loadPracticeLog(storage)[0]?.sessionDistanceMeters).toBeNull();
  });

  it("clears the log", () => {
    const storage = memory();
    appendPracticeLog(entry(), storage);
    expect(clearPracticeLog(storage)).toBe(true);
    expect(loadPracticeLog(storage)).toEqual([]);
    expect(summarizePracticeLog([])).toEqual({ sessions: 0, answers: 0, accuracy: null });
  });
});

describe("practice log export", () => {
  it("writes UTF-8 CSV with a BOM and escapes Japanese commas", () => {
    const csv = practiceLogToCsv([
      entry({ questionText: "駅は、どこ?", inputMethod: "voice", sessionFitScore: 80 }),
      entry({ questionText: 'Say "A", please', questionId: "q02" }),
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("questionText,correctAnswer,userAnswer,inputMethod");
    expect(csv).toContain("駅は、どこ?");
    expect(csv).toContain('"Say ""A"", please"');
    expect(csv).toContain("voice");
    expect(csv).toContain(",80");
  });

  it("names the download with the local date and time", () => {
    const when = new Date(2026, 11, 8, 9, 5);
    expect(practiceLogFilename(when, "json")).toBe("2jolab-run-log-20261208-0905.json");
    expect(practiceLogFilename(when, "csv")).toBe("2jolab-run-log-20261208-0905.csv");
  });
});
