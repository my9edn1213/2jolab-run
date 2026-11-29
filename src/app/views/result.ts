import type { LearningSession } from "../../domain/types";

export interface ResultViewModel {
  session: LearningSession | null;
}

export interface ResultViewHandlers {
  onHome: () => void;
  onResume: () => void;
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

  el.innerHTML = `
    <h1>結果</h1>
    <p>このセッションで聞いた問題数</p>
    <div class="metric">${count}</div>
    <div class="status-line" style="margin-top:1rem">距離: ${distance}</div>
    <div class="stack" style="margin-top:1.5rem">
      <button type="button" class="btn btn-primary" data-action="resume">続きから再開</button>
      <button type="button" class="btn btn-secondary" data-action="home">ホームへ</button>
    </div>
  `;

  el.querySelector('[data-action="resume"]')?.addEventListener("click", handlers.onResume);
  el.querySelector('[data-action="home"]')?.addEventListener("click", handlers.onHome);
}
