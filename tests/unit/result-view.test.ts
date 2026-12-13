import { describe, expect, it } from "vitest";
import { renderResult, type ResultAnswerRow } from "../../src/app/views/result";
import type { LearningSession } from "../../src/domain/types";

function mount(): HTMLElement {
  return {
    innerHTML: "",
    querySelector: () => null,
  } as unknown as HTMLElement;
}

const session: LearningSession = {
  id: "s1",
  contentId: "part2-sample-v1",
  startedAt: "2026-12-06T00:00:00.000Z",
  endedAt: "2026-12-06T00:10:00.000Z",
  status: "ended",
  heardQuestionIds: ["q01", "q02"],
  listenedCount: 2,
  distanceMeters: null,
  distanceStatus: "unavailable",
  cursorQuestionId: "q03",
};

function row(partial: Partial<ResultAnswerRow> & Pick<ResultAnswerRow, "choice">): ResultAnswerRow {
  return {
    label: "Q1",
    correctChoice: "A",
    correct: partial.choice === "A",
    transcript: "Where is the station?",
    inputMethod: "button",
    answeredAt: "2026-12-06T00:01:00.000Z",
    ...partial,
  };
}

describe("renderResult", () => {
  it("shows the score, both answers, and the transcript", () => {
    const el = mount();
    renderResult(
      el,
      {
        session,
        answers: [
          row({ label: "Q1", choice: "A", correctChoice: "A", correct: true, transcript: "Where is <b>here</b>?" }),
          row({
            label: "Q2",
            choice: "C",
            correctChoice: "B",
            correct: false,
            transcript: "Would you mind closing the window?",
            inputMethod: "voice",
          }),
        ],
      },
      { onHome() {}, onResume() {} },
    );
    expect(el.innerHTML).toContain("1/2");
    expect(el.innerHTML).toContain("50%");
    expect(el.innerHTML).toContain("正解");
    expect(el.innerHTML).toContain("不正解");
    expect(el.innerHTML).toContain("あなたの解答 A · 正解 A");
    expect(el.innerHTML).toContain("あなたの解答 C · 正解 B");
    expect(el.innerHTML).toContain("Where is &lt;b&gt;here&lt;/b&gt;?");
    expect(el.innerHTML).not.toContain("<b>here</b>");
  });

  it("keeps an older answer that has no key, and does not invent a score for it", () => {
    const el = mount();
    renderResult(
      el,
      {
        session,
        answers: [
          row({
            label: "q-old",
            choice: "B",
            correctChoice: null,
            correct: null,
            transcript: null,
          }),
        ],
      },
      { onHome() {}, onResume() {} },
    );
    expect(el.innerHTML).toContain("採点なし");
    expect(el.innerHTML).toContain("あなたの解答 B");
    expect(el.innerHTML).not.toContain("あなたの解答 B · 正解");
    expect(el.innerHTML).not.toContain("%");
  });

  it("shows the measured distance next to the questions heard", () => {
    const measured = { ...session, distanceMeters: 1234, distanceStatus: "measured" as const };
    const el = mount();
    renderResult(el, { session: measured, answers: [] }, { onHome() {}, onResume() {} });
    expect(el.innerHTML).toContain("距離: 1.23 km");

    const partial = { ...session, distanceMeters: 640, distanceStatus: "partial" as const };
    renderResult(el, { session: partial, answers: [] }, { onHome() {}, onResume() {} });
    expect(el.innerHTML).toContain("640 m（一部区間のみ）");
  });

  it("says the distance was not measured when location was unavailable", () => {
    const el = mount();
    renderResult(el, { session, answers: [] }, { onHome() {}, onResume() {} });
    expect(el.innerHTML).toContain("未計測");
    expect(el.innerHTML).toContain("このセッションで聞いた問題数");
  });
});
