import type { AnswerInputMethod, Choice, LearningSession } from "../../domain/types";
import { escapeHtml } from "../html";

export interface ResultAnswerRow {
  label: string;
  choice: Choice;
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
  const answerHtml =
    model.answers.length === 0
      ? `<p class="muted">このセッションの解答はまだありません。</p>`
      : `<ul class="answer-list">${model.answers
          .map(
            (answer) => `
          <li class="answer-row">
            <span>${escapeHtml(answer.label)}</span>
            <span class="answer-choice">${escapeHtml(answer.choice)}</span>
            <span class="muted">${escapeHtml(methodLabel(answer.inputMethod))} · ${escapeHtml(formatTime(answer.answeredAt))}</span>
          </li>`,
          )
          .join("")}</ul>`;

  el.innerHTML = `
    <h1>結果</h1>
    <p>このセッションで聞いた問題数</p>
    <div class="metric">${count}</div>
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
