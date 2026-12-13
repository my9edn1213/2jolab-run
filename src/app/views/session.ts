import type { Choice, LearningSession, Question } from "../../domain/types";
import { escapeHtml } from "../html";
import { PLAYBACK_SPEEDS, formatSpeed } from "../../audio/speed";

export interface FitReadout {
  connected: boolean;
  score: number | null;
  bpm: number | null;
  targetText: string;
}

export interface SessionViewModel {
  session: LearningSession | null;
  current: Question | null;
  playing: boolean;
  listening: boolean;
  message: string;
  fit?: FitReadout;
  /** True while a review of missed questions is running. */
  review?: boolean;
  /** Distance status line. Empty when GPS is off. */
  distanceText?: string;
  /** Current playback speed. The speed buttons are left out when absent. */
  playbackSpeed?: number;
}

export interface SessionViewHandlers {
  onPlay: () => void;
  onPause: () => void;
  onChoice: (choice: Choice) => void;
  onSkip: () => void;
  onEnd: () => void;
  onSpeedChange?: (speed: number) => void;
}

const CHOICES: Choice[] = ["A", "B", "C"];

export function renderSession(
  el: HTMLElement,
  model: SessionViewModel,
  handlers: SessionViewHandlers,
): void {
  const label = model.current?.promptLabel ?? model.current?.id ?? "—";
  const listened = model.session?.listenedCount ?? 0;
  const liveClass = model.listening ? "mic-banner is-live" : "mic-banner";
  const liveText = model.listening ? "聞いています" : model.playing ? "再生中" : "ボタンで解答";

  el.innerHTML = `
    <h1>${model.review ? "復習中" : "学習中"}</h1>
    ${fitBlock(model.fit)}
    <p>いまの問題: <strong>${escapeHtml(label)}</strong></p>
    <div class="status-line">このセッションで聞いた問題: <span class="metric" style="font-size:1.25rem">${listened}</span></div>
    ${model.distanceText ? `<div class="status-line" data-role="distance">${escapeHtml(model.distanceText)}</div>` : ""}
    <div class="${liveClass}" role="status">
      <span class="mic-dot" aria-hidden="true"></span>
      <span>${liveText}</span>
    </div>
    <p class="muted" aria-live="polite">${escapeHtml(model.message)}</p>
    <div class="choice-row" style="margin-top:0.5rem">
      ${CHOICES.map(
        (choice) =>
          `<button type="button" class="btn btn-primary btn-choice" data-choice="${choice}" aria-label="${choice}">${choice}</button>`,
      ).join("")}
      <button type="button" class="btn btn-secondary btn-skip" data-action="skip">スキップ</button>
    </div>
    <div class="session-controls" style="margin-top:0.75rem">
      <button type="button" class="btn btn-secondary" data-action="play" ${model.playing ? "disabled" : ""}>再生</button>
      <button type="button" class="btn btn-secondary" data-action="pause" ${model.playing ? "" : "disabled"}>一時停止</button>
      <button type="button" class="btn btn-danger" data-action="end">終了</button>
    </div>
    ${speedRow(model.playbackSpeed)}
    <p class="disclosure">
      音声での解答には Chrome の音声認識（Web Speech API）を使います。認識のため、音声が Google のサーバーに送信される場合があります。マイクを使わないときや、うまく聞き取れないときは、画面の A / B / C ボタンで解答できます。
    </p>
  `;

  el.querySelector('[data-action="play"]')?.addEventListener("click", handlers.onPlay);
  el.querySelector('[data-action="pause"]')?.addEventListener("click", handlers.onPause);
  el.querySelector('[data-action="skip"]')?.addEventListener("click", handlers.onSkip);
  el.querySelector('[data-action="end"]')?.addEventListener("click", handlers.onEnd);
  for (const speed of PLAYBACK_SPEEDS) {
    el.querySelector(`[data-speed="${speed}"]`)?.addEventListener("click", () => handlers.onSpeedChange?.(speed));
  }
  for (const choice of CHOICES) {
    el.querySelector(`[data-choice="${choice}"]`)?.addEventListener("click", () => {
      handlers.onChoice(choice);
    });
  }
}

function speedRow(speed: number | undefined): string {
  if (speed === undefined) return "";
  const buttons = PLAYBACK_SPEEDS.map((value) => {
    const on = value === speed;
    return `<button type="button" class="btn btn-speed${on ? " is-on" : ""}" data-speed="${value}" aria-pressed="${on}">${formatSpeed(value)}</button>`;
  }).join("");
  return `<div class="speed-row" role="group" aria-label="再生速度" style="margin-top:0.75rem">${buttons}</div>`;
}

export function paintFit(root: HTMLElement, fit: FitReadout): boolean {
  const score = root.querySelector("[data-fit-score]");
  const bpm = root.querySelector("[data-fit-bpm]");
  const target = root.querySelector("[data-fit-target]");
  if (!score || !bpm || !target) return false;
  score.textContent = fit.score == null ? "—" : String(fit.score);
  bpm.textContent = fit.bpm == null ? "— bpm" : `${Math.round(fit.bpm)} bpm`;
  target.textContent = fit.targetText;
  return true;
}

function fitBlock(fit: FitReadout | undefined): string {
  if (!fit) return "";
  const score = fit.score == null ? "—" : String(fit.score);
  const bpm = fit.bpm == null ? "— bpm" : `${Math.round(fit.bpm)} bpm`;
  return `
    <div class="fit-readout" role="status">
      <div class="fit-score" data-fit-score>${score}</div>
      <div class="fit-bpm" data-fit-bpm>${escapeHtml(bpm)}</div>
      <p class="muted fit-target" data-fit-target>${escapeHtml(fit.targetText)}</p>
    </div>`;
}
