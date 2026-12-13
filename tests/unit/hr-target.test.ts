import { describe, expect, it } from "vitest";
import { renderHome, type HeartHomeState, type HomeViewModel } from "../../src/app/views/home";
import { chooseFitTarget, MIN_PERSONAL_ANSWERS, type FitObservation } from "../../src/heart/personalize";
import {
  defaultHeartSettings,
  loadHeartSettings,
  sanitizeHeartSettings,
  saveHeartSettings,
} from "../../src/heart/settings";
import { answeredSinceReset, describeFitTarget } from "../../src/heart/target";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

const HR_MAX = 176;

function observations(count: number, bpm: number, correct: boolean): FitObservation[] {
  return Array.from({ length: count }, () => ({ bpm, correct, responseTimeMs: 1500 }));
}

describe("describeFitTarget", () => {
  it("says the standard guide is in use and counts toward 30 answers", () => {
    const target = chooseFitTarget(HR_MAX, observations(12, 140, true));
    const info = describeFitTarget(target);
    expect(info.source).toBe("default");
    expect(info.bpm).toBe(Math.round(HR_MAX * 0.6));
    expect(info.kindLabel).toContain("標準ガイド");
    expect(info.detail).toContain("12/30");
    expect(info.detail).toContain("あと18問");
    expect(info.canReset).toBe(true);
  });

  it("still shows the standard guide with fewer than 30 answers, however accurate", () => {
    const target = chooseFitTarget(HR_MAX, observations(MIN_PERSONAL_ANSWERS - 1, 150, true));
    expect(describeFitTarget(target).source).toBe("default");
    expect(describeFitTarget(target).bpm).toBe(Math.round(HR_MAX * 0.6));
  });

  it("has nothing to reset before any answers are counted", () => {
    const info = describeFitTarget(chooseFitTarget(HR_MAX, []));
    expect(info.canReset).toBe(false);
    expect(info.detail).toContain("0/30");
  });

  it("shows the personal band, its bpm, and that it is yours", () => {
    const target = chooseFitTarget(HR_MAX, [
      ...observations(20, 150, true),
      ...observations(10, 120, false),
    ]);
    const info = describeFitTarget(target);
    expect(info.source).toBe("personal");
    expect(info.bpm).toBe(150);
    expect(info.kindLabel).toBe("あなたの帯");
    expect(info.detail).toContain("30問");
    expect(info.canReset).toBe(true);
  });

  it("explains a standard guide that has 30 answers but no usable band", () => {
    const spread = Array.from({ length: 30 }, (_, i) => ({
      bpm: 100 + i * 10,
      correct: true,
      responseTimeMs: 1000,
    }));
    const info = describeFitTarget(chooseFitTarget(HR_MAX, spread));
    expect(info.source).toBe("default");
    expect(info.detail).toContain("30問");
    expect(info.detail).not.toContain("あと");
  });
});

describe("resetting the personal target", () => {
  it("counts only answers saved at or after the reset time", () => {
    const resetAt = "2026-12-13T03:00:00.000Z";
    expect(answeredSinceReset("2026-12-13T02:59:59.000Z", resetAt)).toBe(false);
    expect(answeredSinceReset("2026-12-13T03:00:00.000Z", resetAt)).toBe(true);
    expect(answeredSinceReset("2026-12-14T00:00:00.000Z", resetAt)).toBe(true);
  });

  it("keeps every answer when there was never a reset", () => {
    expect(answeredSinceReset("2026-01-01T00:00:00.000Z", null)).toBe(true);
  });

  it("keeps an answer whose time cannot be read", () => {
    expect(answeredSinceReset("not a date", "2026-12-13T03:00:00.000Z")).toBe(true);
  });

  it("goes back to the 60% guide after a reset, and the saved answers are untouched", () => {
    const history = [
      ...observations(20, 150, true).map((o, i) => ({ ...o, answeredAt: `2026-12-10T00:${String(i).padStart(2, "0")}:00.000Z` })),
      ...observations(10, 120, false).map((o, i) => ({ ...o, answeredAt: `2026-12-11T00:${String(i).padStart(2, "0")}:00.000Z` })),
    ];
    const before = chooseFitTarget(HR_MAX, history);
    expect(before.source).toBe("personal");

    const resetAt = "2026-12-12T00:00:00.000Z";
    const counted = history.filter((row) => answeredSinceReset(row.answeredAt, resetAt));
    const after = chooseFitTarget(HR_MAX, counted);
    expect(after.source).toBe("default");
    expect(after.targetBpm).toBeCloseTo(HR_MAX * 0.6);
    expect(history).toHaveLength(30);
  });

  it("learns again from answers saved after the reset", () => {
    const resetAt = "2026-12-12T00:00:00.000Z";
    const later = observations(MIN_PERSONAL_ANSWERS, 140, true).map((o) => ({
      ...o,
      answeredAt: "2026-12-12T01:00:00.000Z",
    }));
    const counted = later.filter((row) => answeredSinceReset(row.answeredAt, resetAt));
    expect(chooseFitTarget(HR_MAX, counted).source).toBe("personal");
  });

  it("saves and reloads the reset time with the heart settings", () => {
    const storage = memory();
    expect(loadHeartSettings(storage).targetResetAt).toBeNull();
    saveHeartSettings({ ...defaultHeartSettings(), targetResetAt: "2026-12-13T03:00:00.000Z" }, storage);
    expect(loadHeartSettings(storage).targetResetAt).toBe("2026-12-13T03:00:00.000Z");
  });

  it("ignores a reset time that is not a date", () => {
    expect(sanitizeHeartSettings({ targetResetAt: "soon" }).targetResetAt).toBeNull();
    expect(sanitizeHeartSettings({ targetResetAt: 5 }).targetResetAt).toBeNull();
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

function heart(target: HeartHomeState["target"]): HeartHomeState {
  return {
    supported: true,
    connected: false,
    status: "未接続",
    age: 44,
    hrMaxOverride: null,
    cuesEnabled: true,
    targetText: "いまの目標: 106 bpm（標準）",
    target,
  };
}

function model(h: HeartHomeState): HomeViewModel {
  return {
    content: null,
    progress: null,
    cacheReady: false,
    cacheProgress: { ready: 0, total: 0 },
    cacheMessage: "",
    preparing: false,
    error: null,
    heart: h,
  };
}

const handlers = { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} };

describe("heart target on the home screen", () => {
  it("shows the bpm, the kind, why, and a reset button", () => {
    const { el } = recordingMount();
    renderHome(
      el,
      model(
        heart({ bpm: 150, kindLabel: "あなたの帯", detail: "30問のうち…", canReset: true }),
      ),
      handlers,
    );
    expect(el.innerHTML).toContain("150 bpm");
    expect(el.innerHTML).toContain("あなたの帯");
    expect(el.innerHTML).toContain("標準の60%に戻す");
    expect(el.innerHTML).toContain("これまでの解答は消えません");
    expect(el.innerHTML).not.toMatch(/data-action="hr-target-reset"\s+disabled/);
  });

  it("disables reset when there is nothing to reset", () => {
    const { el } = recordingMount();
    renderHome(
      el,
      model(
        heart({ bpm: 106, kindLabel: "標準ガイド（最大心拍の60%）", detail: "0/30", canReset: false }),
      ),
      handlers,
    );
    expect(el.innerHTML).toMatch(/data-action="hr-target-reset"\s+disabled/);
  });

  it("calls the reset handler when the button is pressed", () => {
    const { el, listeners } = recordingMount();
    let resets = 0;
    renderHome(
      el,
      model(heart({ bpm: 150, kindLabel: "あなたの帯", detail: "x", canReset: true })),
      { ...handlers, onHeartTargetReset: () => (resets += 1) },
    );
    listeners.get('[data-action="hr-target-reset"]')!();
    expect(resets).toBe(1);
  });

  it("falls back to the one-line target text without target details", () => {
    const { el } = recordingMount();
    renderHome(el, model(heart(undefined)), handlers);
    expect(el.innerHTML).toContain("いまの目標: 106 bpm（標準）");
    expect(el.innerHTML).not.toContain("hr-target-reset");
  });

  it("escapes the detail text", () => {
    const { el } = recordingMount();
    renderHome(
      el,
      model(heart({ bpm: 106, kindLabel: "<b>x</b>", detail: "<i>y</i>", canReset: true })),
      handlers,
    );
    expect(el.innerHTML).not.toContain("<b>x</b>");
    expect(el.innerHTML).not.toContain("<i>y</i>");
  });
});
