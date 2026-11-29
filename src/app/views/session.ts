import type { LearningSession, Question } from "../../domain/types";

export interface SessionViewModel {
  session: LearningSession | null;
  current: Question | null;
  playing: boolean;
  message: string;
}

export interface SessionViewHandlers {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onEnd: () => void;
}

export function renderSession(
  el: HTMLElement,
  model: SessionViewModel,
  handlers: SessionViewHandlers,
): void {
  const label = model.current?.promptLabel ?? model.current?.id ?? "—";
  const listened = model.session?.listenedCount ?? 0;

  el.innerHTML = `
    <h1>学習中</h1>
    <p>いまの問題: <strong>${label}</strong></p>
    <div class="status-line">このセッションで聞いた問題: <span class="metric" style="font-size:1.25rem">${listened}</span></div>
    <p class="muted">${model.message}</p>
    <div class="session-controls" style="margin-top:1rem">
      <button type="button" class="btn btn-primary" data-action="play" ${model.playing ? "disabled" : ""}>再生</button>
      <button type="button" class="btn btn-secondary" data-action="pause" ${model.playing ? "" : "disabled"}>一時停止</button>
      <button type="button" class="btn btn-secondary" data-action="next">次へ</button>
      <button type="button" class="btn btn-danger" data-action="end">終了</button>
    </div>
  `;

  el.querySelector('[data-action="play"]')?.addEventListener("click", handlers.onPlay);
  el.querySelector('[data-action="pause"]')?.addEventListener("click", handlers.onPause);
  el.querySelector('[data-action="next"]')?.addEventListener("click", handlers.onNext);
  el.querySelector('[data-action="end"]')?.addEventListener("click", handlers.onEnd);
}
