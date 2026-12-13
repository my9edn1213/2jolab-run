import type { AnswerInputMethod, Choice, LearningSession } from "../../domain/types";
import { summarizeScore } from "../../domain/grade";
import { formatDistance } from "../../distance/distance";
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
  /** The three spoken responses, when the question is still in the content. */
  choices?: Record<Choice, string> | null;
}

/** A question that was heard but skipped. It is not graded. */
export interface ResultSkipRow {
  label: string;
  transcript: string | null;
  choices: Record<Choice, string> | null;
  correctChoice: Choice | null;
}

export type ResultReviewRow =
  | ({ kind: "answer" } & ResultAnswerRow)
  | ({ kind: "skip" } & ResultSkipRow);

export interface HeartBandRow {
  label: string;
  count: number;
  accuracyPercent: number;
}

export interface HeartZoneRow {
  label: string;
  seconds: number;
}

export interface HeartResultSummary {
  averageScore: number | null;
  targetText: string;
  zones: HeartZoneRow[];
  bands: HeartBandRow[];
}

export interface ResultViewModel {
  session: LearningSession | null;
  answers: ResultAnswerRow[];
  /** Every question heard, skips included, in the order heard. */
  review?: ResultReviewRow[];
  heart?: HeartResultSummary | null;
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

function choicesHtml(choices: Record<Choice, string> | null | undefined): string {
  if (!choices) return "";
  const keys: Choice[] = ["A", "B", "C"];
  return `<ol class="answer-choices">${keys
    .map((key) => `<li><span class="choice-key">${key}</span> ${escapeHtml(choices[key])}</li>`)
    .join("")}</ol>`;
}

function skipBlock(skip: ResultSkipRow): string {
  const transcript = skip.transcript
    ? `<p class="answer-transcript">${escapeHtml(skip.transcript)}</p>`
    : "";
  const key = skip.correctChoice ? ` · 正解 ${escapeHtml(skip.correctChoice)}` : "";
  return `
    <li class="answer-row is-skipped">
      <div class="answer-head">
        <span>${escapeHtml(skip.label)}</span>
        <span class="answer-mark">スキップ</span>
      </div>
      <p class="answer-compare">解答なし（採点しません）${key}</p>
      ${transcript}
      ${choicesHtml(skip.choices)}
    </li>`;
}

function reviewBlock(row: ResultReviewRow): string {
  return row.kind === "skip" ? skipBlock(row) : answerBlock(row);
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
      ${choicesHtml(answer.choices)}
      <p class="muted answer-meta">${escapeHtml(methodLabel(answer.inputMethod))} · ${escapeHtml(formatTime(answer.answeredAt))}</p>
    </li>`;
}

export function renderResult(
  el: HTMLElement,
  model: ResultViewModel,
  handlers: ResultViewHandlers,
): void {
  const count = model.session?.listenedCount ?? 0;
  const meters = model.session?.distanceMeters;
  const distance =
    meters == null
      ? "未計測（位置情報を使えませんでした）"
      : model.session?.distanceStatus === "partial"
        ? `${formatDistance(meters)}（一部区間のみ）`
        : formatDistance(meters);
  const score = summarizeScore(model.answers.map((answer) => answer.correct));
  const scoreHtml = score
    ? `<p>正解</p>
    <div class="metric">${score.correct}/${score.graded}</div>
    <p class="muted">${score.percentage}%</p>`
    : "";
  const review = model.review;
  const skipCount = review ? review.filter((row) => row.kind === "skip").length : 0;
  const answerHtml = review
    ? review.length === 0
      ? `<p class="muted">このセッションで聞いた問題はまだありません。「続きから再開」でもう一度始められます。</p>`
      : `<p class="muted">解答 ${review.length - skipCount}問 · スキップ ${skipCount}問（スキップは採点しません）</p>
         <ul class="answer-list">${review.map(reviewBlock).join("")}</ul>`
    : model.answers.length === 0
      ? `<p class="muted">このセッションの解答はまだありません。</p>`
      : `<ul class="answer-list">${model.answers.map(answerBlock).join("")}</ul>`;

  el.innerHTML = `
    <h1>結果</h1>
    ${scoreHtml}
    <p>このセッションで聞いた問題数</p>
    <div class="metric metric-small">${count}</div>
    <div class="status-line" style="margin-top:1rem">距離: ${escapeHtml(distance)}</div>
    ${heartSummaryHtml(model.heart)}
    <h2 style="margin-top:1.5rem">${review ? "聞いた問題" : "解答"}</h2>
    ${answerHtml}
    <div class="stack" style="margin-top:1.5rem">
      <button type="button" class="btn btn-primary" data-action="resume">続きから再開</button>
      <button type="button" class="btn btn-secondary" data-action="home">ホームへ</button>
    </div>
  `;

  el.querySelector('[data-action="resume"]')?.addEventListener("click", handlers.onResume);
  el.querySelector('[data-action="home"]')?.addEventListener("click", handlers.onHome);
}

function formatSeconds(seconds: number): string {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function heartSummaryHtml(heart: HeartResultSummary | null | undefined): string {
  if (!heart) return "";
  const average = heart.averageScore == null ? "—" : String(heart.averageScore);
  const zones = heart.zones
    .map(
      (zone) =>
        `<li><span>${escapeHtml(zone.label)}</span><span>${formatSeconds(zone.seconds)}</span></li>`,
    )
    .join("");
  const bands =
    heart.bands.length === 0
      ? `<p class="muted">このセッションの心拍つき解答はまだありません。</p>`
      : `<ul class="zone-list">${heart.bands
          .map(
            (band) =>
              `<li><span>${escapeHtml(band.label)}</span><span>${band.count}問 · ${band.accuracyPercent}%</span></li>`,
          )
          .join("")}</ul>`;
  return `
    <h2 style="margin-top:1.5rem">学習フィット</h2>
    <p class="muted">${escapeHtml(heart.targetText)}</p>
    <p>平均スコア</p>
    <div class="metric metric-small">${average}</div>
    <ul class="zone-list">${zones}</ul>
    ${bands}`;
}
