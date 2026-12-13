import { describe, expect, it } from "vitest";
import { accuracyByHrBand, dailyAccuracy, localDayKey, shortDayLabel } from "../../src/log/charts";
import type { PracticeLogEntry } from "../../src/log/practice-log";
import { accuracyBarsSvg, dailyChartHtml, hrBandChartHtml } from "../../src/app/views/charts";
import { renderProgress } from "../../src/app/views/progress";
import type { ProgressSummary } from "../../src/domain/types";

let seq = 0;
function row(partial: Partial<PracticeLogEntry>): PracticeLogEntry {
  seq += 1;
  return {
    timestamp: "2026-12-10T03:00:00.000Z",
    sessionId: "s1",
    questionId: `q${seq}`,
    questionText: "Where?",
    correctAnswer: "A",
    userAnswer: "A",
    inputMethod: "voice",
    correct: true,
    responseTimeMs: 1500,
    heartRateBpm: null,
    sessionFitScore: null,
    ...partial,
  };
}

const utcDay = (timestamp: string) => timestamp.slice(0, 10);

describe("accuracy by heart-rate band", () => {
  it("splits graded heart-rate answers into <120, 120–139, 140–159 and 160+", () => {
    const rows = [
      row({ heartRateBpm: 110, correct: true }),
      row({ heartRateBpm: 119, correct: false }),
      row({ heartRateBpm: 120, correct: true }),
      row({ heartRateBpm: 139, correct: true }),
      row({ heartRateBpm: 135, correct: true }),
      row({ heartRateBpm: 140, correct: false }),
      row({ heartRateBpm: 159, correct: true }),
      row({ heartRateBpm: 165, correct: false }),
      // Not counted: no heart rate, or not graded.
      row({ heartRateBpm: null, correct: true }),
      row({ heartRateBpm: 130, correct: null }),
    ];
    const chart = accuracyByHrBand(rows);
    expect(chart.total).toBe(8);
    expect(chart.bars.map((bar) => [bar.label, bar.count, bar.accuracyPercent])).toEqual([
      ["<120", 2, 50],
      ["120–139", 3, 100],
      ["140–159", 2, 50],
      ["160+", 1, 0],
    ]);
    expect(chart.bestId).toBe("120");
  });

  it("needs three answers before a band can be best, and otherwise picks the busiest band", () => {
    const lucky = [row({ heartRateBpm: 170, correct: true }), row({ heartRateBpm: 130, correct: false }), row({ heartRateBpm: 131, correct: true }), row({ heartRateBpm: 132, correct: true }), row({ heartRateBpm: 133, correct: false })];
    expect(accuracyByHrBand(lucky).bestId).toBe("120");
    const few = [row({ heartRateBpm: 150, correct: true }), row({ heartRateBpm: 151, correct: false }), row({ heartRateBpm: 100, correct: true })];
    expect(accuracyByHrBand(few).bestId).toBe("140");
  });

  it("is empty without heart-rate answers", () => {
    const chart = accuracyByHrBand([row({}), row({ correct: null, heartRateBpm: 140 })]);
    expect(chart.total).toBe(0);
    expect(chart.bestId).toBeNull();
    expect(chart.bars.every((bar) => bar.count === 0 && bar.accuracyPercent === null)).toBe(true);
  });
});

describe("daily accuracy", () => {
  it("groups graded answers by day, oldest first, and keeps only the most recent days", () => {
    const rows = [
      row({ timestamp: "2026-12-01T01:00:00.000Z", correct: true }),
      row({ timestamp: "2026-12-03T01:00:00.000Z", correct: true }),
      row({ timestamp: "2026-12-03T05:00:00.000Z", correct: false }),
      row({ timestamp: "2026-12-05T01:00:00.000Z", correct: true }),
      row({ timestamp: "2026-12-05T02:00:00.000Z", correct: null }),
      row({ timestamp: "not a date", correct: true }),
    ];
    const chart = dailyAccuracy(rows, { maxDays: 2, dayOf: (t) => (t.startsWith("2026") ? utcDay(t) : null) });
    expect(chart.bars.map((bar) => [bar.id, bar.label, bar.count, bar.accuracyPercent])).toEqual([
      ["2026-12-03", "12/3", 2, 50],
      ["2026-12-05", "12/5", 1, 100],
    ]);
    expect(chart.total).toBe(3);
  });

  it("defaults to the phone's local day and up to 14 days", () => {
    const rows = Array.from({ length: 20 }, (_, index) =>
      row({ timestamp: new Date(2026, 10, index + 1, 12).toISOString() }),
    );
    const chart = dailyAccuracy(rows);
    expect(chart.bars).toHaveLength(14);
    expect(chart.bars[13]!.id).toBe("2026-11-20");
    expect(localDayKey(new Date(2026, 11, 13, 23, 30).toISOString())).toBe("2026-12-13");
    expect(localDayKey("nope")).toBeNull();
    expect(shortDayLabel("2026-01-09")).toBe("1/9");
  });

  it("is empty when nothing was graded", () => {
    expect(dailyAccuracy([row({ correct: null })]).bars).toEqual([]);
  });
});

describe("chart rendering", () => {
  it("draws one SVG bar per band with counts and highlights the best band", () => {
    const chart = accuracyByHrBand([
      row({ heartRateBpm: 125, correct: true }),
      row({ heartRateBpm: 126, correct: true }),
      row({ heartRateBpm: 127, correct: true }),
      row({ heartRateBpm: 150, correct: false }),
    ]);
    const html = hrBandChartHtml(chart);
    expect(html).toContain("心拍帯別の正答率");
    expect(html).toContain("<svg");
    expect(html.match(/<rect /g)).toHaveLength(4);
    expect(html).toContain('data-bar="120" data-best="true"');
    expect(html).toContain("chart-bar is-best");
    expect(html).toContain("chart-bar is-empty");
    expect(html).toContain("3問");
    expect(html).toContain("120–139 bpm");
    expect(html).toContain("100%");
  });

  it("marks a best band with few answers as a rough guide", () => {
    const html = hrBandChartHtml(accuracyByHrBand([row({ heartRateBpm: 150, correct: true })]));
    expect(html).toContain("まだ少ないので目安です");
  });

  it("shows a single quiet line when there is no data", () => {
    const hr = hrBandChartHtml(accuracyByHrBand([]));
    expect(hr).toContain('data-role="chart-empty"');
    expect(hr).not.toContain("<svg");
    const daily = dailyChartHtml(dailyAccuracy([]));
    expect(daily).toContain('data-role="chart-empty"');
    expect(daily).not.toContain("<svg");
  });

  it("draws the daily chart with day labels and totals", () => {
    const html = dailyChartHtml(
      dailyAccuracy(
        [row({ timestamp: "2026-12-12T01:00:00.000Z" }), row({ timestamp: "2026-12-13T01:00:00.000Z", correct: false })],
        { dayOf: utcDay },
      ),
    );
    expect(html).toContain("日別の正答率推移");
    expect(html).toContain("12/12");
    expect(html).toContain("12/13");
    expect(html).toContain("0%");
    expect(html).toContain("直近2日（合計2問）");
  });

  it("escapes labels", () => {
    const svg = accuracyBarsSvg([{ id: "<x>", label: "<b>", count: 1, correct: 1, accuracyPercent: 100 }], { title: "t" });
    expect(svg).not.toContain("<b>");
    expect(svg).toContain("&lt;b&gt;");
  });
});

describe("進捗 screen charts", () => {
  const summary = (hasAnySession: boolean): ProgressSummary => ({
    totalDistanceMeters: 0,
    totalListenedCount: hasAnySession ? 3 : 0,
    sessionCount: hasAnySession ? 1 : 0,
    measuredSessionCount: 0,
    hasAnySession,
    uniqueCompletedCount: 0,
    totalQuestionCount: 45,
    completionRatio: 0,
  });
  const el = () => ({ innerHTML: "", querySelector: () => null }) as unknown as HTMLElement;
  const handlers = { onHome() {} };
  const withData = {
    hrBands: accuracyByHrBand([row({ heartRateBpm: 130 })]),
    daily: dailyAccuracy([row({})], { dayOf: utcDay }),
  };
  const empty = { hrBands: accuracyByHrBand([]), daily: dailyAccuracy([]) };

  it("shows both charts under the totals", () => {
    const mount = el();
    renderProgress(mount, { summary: summary(true), charts: withData }, handlers);
    expect(mount.innerHTML).toContain('data-chart="daily"');
    expect(mount.innerHTML).toContain('data-chart="hr-band"');
  });

  it("shows empty-state lines after a session with no graded data", () => {
    const mount = el();
    renderProgress(mount, { summary: summary(true), charts: empty }, handlers);
    expect(mount.innerHTML.match(/data-role="chart-empty"/g)).toHaveLength(2);
  });

  it("adds nothing before the first session, or on an error", () => {
    const first = el();
    renderProgress(first, { summary: summary(false), charts: empty }, handlers);
    expect(first.innerHTML).not.toContain("data-chart");
    const failed = el();
    renderProgress(failed, { summary: summary(true), charts: withData, error: "x" }, handlers);
    expect(failed.innerHTML).not.toContain("data-chart");
  });
});
