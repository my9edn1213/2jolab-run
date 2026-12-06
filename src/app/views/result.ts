import type { AnswerInputMethod, Choice, LearningSession } from "../../domain/types";
import { summarizeScore } from "../../domain/grade";
import { escapeHtml } from "../html";

export interface ResultAnswerRow {
  label: string;
  choice: Choice;
  /** Null when this saved answer has no key (older content, or the question is gone). */
  correctChoice: Choice | null;
  correct: boolean | null;
  transcript: string | null;
  inputMethod: AnswerInputMethod;
  answeredAt: string;
}

export interface ResultViewModel {
  session: LearningSession | null;
  answers: ResultAnswerRow[];
}

export interface ResultViewHandlers {
  onHome: () => void;
  onResume: () => void;
}

function methodLabel(method: AnswerInputMethod): string {
  return method === "voice" ? "音声" : "ボタン";
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ja-JP", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function answerBlock(answer: ResultAnswerRow): string {
  const mark =
    answer.correct == null ? "採点なし" : answer.correct ? "正解" : "不正解";
  const rowClass =
    answer.correct == null
      ? "answer-row"
      : answer.correct
        ? "answer-row is-correct"
        : "answer-row is-wrong";
  const comparison =
    answer.correctChoice == null
      ? `あなたの解答 ${escapeHtml(answer.choice)}`
      : `あなたの解答 ${escapeHtml(answer.choice)} · 正解 ${escapeHtml(answer.correctChoice)}`;
  const transcript = answer.transcript
    ? `<p class="answer-transcript">${escapeHtml(answer.transcript)}</p>`
    : "";
  return `
    <li class="${rowClass}">
      <div class="answer-head">
        <span>${escapeHtml(answer.label)}</span>
        <span class="answer-mark">${mark}</span>
      </div>
      <p class="answer-compare">${comparison}</p>
      ${transcript}
      <p class="muted answer-meta">${escapeHtml(methodLabel(answer.inputMethod))} · ${escapeHtml(formatTime(answer.answeredAt))}</p>
    </li>`;
}

export function renderResult(
  el: HTMLElement,
  model: ResultViewModel,
  handlers: ResultViewHandlers,
): void {
  const count = model.session?.listenedCount ?? 0;
  const distance =
    model.session?.distanceMeters == null
      ? "未計測（位置情報は後続機能）"
      : `${Math.round(model.session.distanceMeters)} m`;
  const score = summarizeScore(model.answers.map((answer) => answer.correct));
  const scoreHtml = score
    ? `<p>正解</p>
    <div class="metric">${score.correct}/${score.graded}</div>
    <p class="muted">${score.percentage}%</p>`
    : "";
  const answerHtml =
    model.answers.length === 0
      ? `<p class="muted">このセッションの解答はまだありません。</p>`
      : `<ul class="answer-list">${model.answers.map(answerBlock).join("")}</ul>`;

  el.innerHTML = `
    <h1>結果</h1>
    ${scoreHtml}
    <p>このセッションで聞いた問題数</p>
    <div class="metric metric-small">${count}</div>
    <div class="status-line" style="margin-top:1rem">距離: ${distance}</div>
    <h2 style="margin-top:1.5rem">解答</h2>
    ${answerHtml}
    <div class="stack" style="margin-top:1.5rem">
      <button type="button" class="btn btn-primary" data-action="resume">続きから再開</button>
      <button type="button" class="btn btn-secondary" data-action="home">ホームへ</button>
    </div>
  `;

  el.querySelector('[data-action="resume"]')?.addEventListener("click", handlers.onResume);
  el.querySelector('[data-action="home"]')?.addEventListener("click", handlers.onHome);
}
