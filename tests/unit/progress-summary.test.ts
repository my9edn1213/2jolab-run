import { describe, expect, it } from "vitest";
import { summarizeProgress } from "../../src/domain/progress";
import { renderProgress } from "../../src/app/views/progress";
import type { LearnerProgress, LearningContent, LearningSession } from "../../src/domain/types";

const choices = { A: "one", B: "two", C: "three" };
const content: LearningContent = {
  id: "c1",
  title: "Part 2",
  part: "part2",
  items: ["q01", "q02", "q03", "q04", "q05"].map((id, order) => ({
    id,
    order,
    audioUrl: `/a/${id}.wav`,
    transcript: id,
    choices,
    correctChoice: "A" as const,
  })),
};

function session(partial: Partial<LearningSession>): LearningSession {
  return {
    id: "s",
    contentId: "c1",
    startedAt: "2026-12-10T00:00:00.000Z",
    endedAt: "2026-12-10T00:30:00.000Z",
    status: "ended",
    heardQuestionIds: [],
    listenedCount: 0,
    distanceMeters: null,
    distanceStatus: "unavailable",
    cursorQuestionId: null,
    ...partial,
  };
}

const progress: LearnerProgress = {
  contentId: "c1",
  nextQuestionId: "q04",
  completedQuestionIds: ["q01", "q02", "q03", "gone"],
  updatedAt: "2026-12-10T00:30:00.000Z",
};

function mount(): HTMLElement {
  const handlers = new Map<string, () => void>();
  return {
    innerHTML: "",
    querySelector(selector: string) {
      const match = /data-action="([^"]+)"/.exec(selector);
      if (!match || !(this as unknown as { innerHTML: string }).innerHTML.includes(selector.slice(1, -1))) {
        return null;
      }
      return { addEventListener: (_: string, fn: () => void) => handlers.set(match[1]!, fn) };
    },
    handlers,
  } as unknown as HTMLElement;
}

describe("summarizeProgress", () => {
  it("totals distance, questions heard, and completion; unmeasured sessions add no distance", () => {
    const summary = summarizeProgress(
      [
        session({ id: "a", listenedCount: 3, distanceMeters: 1200, distanceStatus: "measured" }),
        session({ id: "b", listenedCount: 2 }),
        session({ id: "c", listenedCount: 4, distanceMeters: 800, distanceStatus: "partial" }),
      ],
      progress,
      content,
    );
    expect(summary).toMatchObject({
      totalDistanceMeters: 2000,
      totalListenedCount: 9,
      sessionCount: 3,
      measuredSessionCount: 2,
      uniqueCompletedCount: 3,
      totalQuestionCount: 5,
      completionRatio: 0.6,
      hasAnySession: true,
    });
  });

  it("counts a measured zero-meter session as measured", () => {
    const summary = summarizeProgress(
      [session({ listenedCount: 1, distanceMeters: 0, distanceStatus: "measured" })],
      null,
      content,
    );
    expect(summary.measuredSessionCount).toBe(1);
    expect(summary.totalDistanceMeters).toBe(0);
  });

  it("ignores sessions that never finished and works with no sessions or progress", () => {
    const summary = summarizeProgress(
      [session({ status: "active", endedAt: null, listenedCount: 5, distanceMeters: 500 })],
      null,
      content,
    );
    expect(summary).toMatchObject({
      hasAnySession: false,
      totalDistanceMeters: 0,
      totalListenedCount: 0,
      uniqueCompletedCount: 0,
      totalQuestionCount: 5,
      completionRatio: 0,
    });
    expect(summarizeProgress([], null, null).totalQuestionCount).toBe(0);
  });
});

describe("renderProgress", () => {
  it("shows the totals when sessions exist", () => {
    const el = mount();
    renderProgress(
      el,
      {
        summary: summarizeProgress(
          [session({ listenedCount: 3, distanceMeters: 1500, distanceStatus: "measured" })],
          progress,
          content,
        ),
      },
      { onHome() {} },
    );
    expect(el.innerHTML).toContain("1.50 km");
    expect(el.innerHTML).toContain("3/5");
    expect(el.innerHTML).toContain("60%");
    expect(el.innerHTML).not.toContain("start-first");
  });

  it("says distance is unmeasured when no session had GPS", () => {
    const el = mount();
    renderProgress(
      el,
      { summary: summarizeProgress([session({ listenedCount: 2 })], progress, content) },
      { onHome() {} },
    );
    expect(el.innerHTML).toContain("未計測");
    expect(el.innerHTML).not.toContain(" 0 m");
  });

  it("offers to start the first session when there are none", () => {
    const el = mount();
    let started = false;
    renderProgress(
      el,
      { summary: summarizeProgress([], null, content) },
      { onHome() {}, onStart: () => (started = true) },
    );
    expect(el.innerHTML).toContain("まだセッションがありません");
    expect(el.innerHTML).toContain("最初のセッションを始める");
    (el as unknown as { handlers: Map<string, () => void> }).handlers.get("start-first")?.();
    expect(started).toBe(true);
  });
});
