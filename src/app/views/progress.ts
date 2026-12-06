import { escapeHtml } from "../html";

export interface ProgressViewModel {
  message: string;
}

export interface ProgressViewHandlers {
  onHome: () => void;
}

export function renderProgress(
  el: HTMLElement,
  model: ProgressViewModel,
  handlers: ProgressViewHandlers,
): void {
  el.innerHTML = `
    <h1>進捗</h1>
    <p class="muted">${escapeHtml(model.message)}</p>
    <div class="stack" style="margin-top:1rem">
      <button type="button" class="btn btn-primary" data-action="home">ホームへ</button>
    </div>
  `;
  el.querySelector('[data-action="home"]')?.addEventListener("click", handlers.onHome);
}
