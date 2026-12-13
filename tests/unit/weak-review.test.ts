import { describe, expect, it } from "vitest";
import { renderHome, type HomeViewModel } from "../../src/app/views/home";
import { renderSession } from "../../src/app/views/session";
import type { LearningContent } from "../../src/domain/types";
import type { PracticeLogEntry } from "../../src/log/practice-log";
import { reviewContent, weakQuestions } from "../../src/log/weak";

const content: LearningContent = {
  id: "c1",
  title: "Part 2",
  part: "part2",
  items: ["q03", "q01", "q02", "q04"].map((id, i) => ({
    id,
    order: id === "q01" ? 1 : id === "q02" ? 2 : id === "q03" ? 3 : 4,
    audioUrl: `audio/${id}.mp3`,
    transcript: `Question ${i}`,
    choices: { A: "a", B: "b", C: "c" },
    correctChoice: "A" as const,
  })),
};

function row(questionId: string, correct: boolean | null, timestamp: string): PracticeLogEntry {
  return {
    timestamp,
    sessionId: "s",
    questionId,
    questionText: "t",
    correctAnswer: "A",
    userAnswer: correct ? "A" : "B",
    inputMethod: "tap",
    correct,
    responseTimeMs: 1000,
    heartRateBpm: null,
    sessionFitScore: null,
  };
}

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe("weakQuestions", () => {
  it("lists a question whose latest graded answer was wrong", () => {
    const log = [row("q01", false, "2026-12-10T00:00:00Z")];
    expect(ids(weakQuestions(log, content))).toEqual(["q01"]);
  });

  it("drops a question once it is answered right", () => {
    const log = [row("q01", false, "2026-12-10T00:00:00Z"), row("q01", true, "2026-12-11T00:00:00Z")];
    expect(weakQuestions(log, content)).toEqual([]);
  });

  it("brings a question back when it is missed again", () => {
    const log = [
      row("q01", false, "2026-12-10T00:00:00Z"),
      row("q01", true, "2026-12-11T00:00:00Z"),
      row("q01", false, "2026-12-12T00:00:00Z"),
    ];
    expect(ids(weakQuestions(log, content))).toEqual(["q01"]);
  });

  it("uses the time of each answer, not the order of the rows", () => {
    const log = [row("q01", true, "2026-12-12T00:00:00Z"), row("q01", false, "2026-12-10T00:00:00Z")];
    expect(weakQuestions(log, content)).toEqual([]);
  });

  it("lets the later row win when two answers share a time", () => {
    const same = "2026-12-10T00:00:00Z";
    expect(ids(weakQuestions([row("q01", true, same), row("q01", false, same)], content))).toEqual(["q01"]);
    expect(weakQuestions([row("q01", false, same), row("q01", true, same)], content)).toEqual([]);
  });

  it("ignores ungraded rows, so they neither add nor clear a question", () => {
    const log = [
      row("q01", false, "2026-12-10T00:00:00Z"),
      row("q01", null, "2026-12-11T00:00:00Z"),
      row("q02", null, "2026-12-11T00:00:00Z"),
    ];
    expect(ids(weakQuestions(log, content))).toEqual(["q01"]);
  });

  it("follows the content order and ignores questions that are gone", () => {
    const log = [
      row("q04", false, "2026-12-10T00:00:00Z"),
      row("gone", false, "2026-12-10T00:00:00Z"),
      row("q02", false, "2026-12-10T00:00:00Z"),
    ];
    expect(ids(weakQuestions(log, content))).toEqual(["q02", "q04"]);
  });

  it("is empty with no log or no content", () => {
    expect(weakQuestions([], content)).toEqual([]);
    expect(weakQuestions([row("q01", false, "2026-12-10T00:00:00Z")], null)).toEqual([]);
  });
});

describe("reviewContent", () => {
  it("narrows the content to the missed questions and keeps the rest of it", () => {
    const review = reviewContent([row("q02", false, "2026-12-10T00:00:00Z")], content);
    expect(review?.id).toBe("c1");
    expect(ids(review!.items)).toEqual(["q02"]);
    expect(review!.items[0]!.audioUrl).toBe("audio/q02.mp3");
  });

  it("is null when nothing was missed", () => {
    expect(reviewContent([row("q02", true, "2026-12-10T00:00:00Z")], content)).toBeNull();
  });
});

function recordingMount() {
  const listeners = new Map<string, () => void>();
  const el = {
    innerHTML: "",
    querySelector(selector: string) {
      return {
        addEventListener(_event: string, fn: () => void) {
          listeners.set(selector, fn);
        },
      };
    },
  } as unknown as HTMLElement;
  return { el, listeners };
}

function homeModel(reviewCount: number | undefined, preparing = false): HomeViewModel {
  return {
    content,
    progress: null,
    cacheReady: true,
    cacheProgress: { ready: 4, total: 4 },
    cacheMessage: "",
    preparing,
    error: null,
    reviewCount,
  };
}

const handlers = { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} };

describe("review button on the home screen", () => {
  it("shows how many questions are queued and starts the review", () => {
    const { el, listeners } = recordingMount();
    let started = 0;
    renderHome(el, homeModel(3), { ...handlers, onStartReview: () => (started += 1) });
    expect(el.innerHTML).toContain("間違えた問題を復習（3問）");
    expect(el.innerHTML).not.toMatch(/data-action="review"\s+disabled/);
    expect(el.innerHTML).not.toContain("review-empty");
    listeners.get('[data-action="review"]')!();
    expect(started).toBe(1);
  });

  it("is disabled with a friendly note when nothing was missed", () => {
    const { el } = recordingMount();
    renderHome(el, homeModel(0), handlers);
    expect(el.innerHTML).toContain("間違えた問題を復習（0問）");
    expect(el.innerHTML).toMatch(/data-action="review"\s+disabled/);
    expect(el.innerHTML).toContain("間違えた問題はありません");
  });

  it("is disabled while audio is being prepared", () => {
    const { el } = recordingMount();
    renderHome(el, homeModel(2, true), handlers);
    expect(el.innerHTML).toMatch(/data-action="review"\s+disabled/);
  });

  it("is left out when the count is unknown", () => {
    const { el } = recordingMount();
    renderHome(el, homeModel(undefined), handlers);
    expect(el.innerHTML).not.toContain("data-action=\"review\"");
  });
});

describe("review session screen", () => {
  const baseModel = {
    session: null,
    current: content.items[0]!,
    playing: false,
    listening: false,
    message: "",
  };
  const noop = { onPlay() {}, onPause() {}, onChoice() {}, onSkip() {}, onEnd() {} };

  it("is titled as a review, and a normal session is not", () => {
    const review = recordingMount();
    renderSession(review.el, { ...baseModel, review: true }, noop);
    expect(review.el.innerHTML).toContain("復習中");
    const normal = recordingMount();
    renderSession(normal.el, baseModel, noop);
    expect(normal.el.innerHTML).toContain("学習中");
    expect(normal.el.innerHTML).not.toContain("復習中");
  });
});

interface NodeFs {
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (await import(/* @vite-ignore */ "node:" + "fs")) as NodeFs;

describe("offline app shell", () => {
  it("bumps the service worker cache so installed apps update", () => {
    const sw = fs.readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
    expect(sw).toContain('APP_SHELL = "app-shell-v11"');
  });
});
