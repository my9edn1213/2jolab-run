import type { PracticeLogSummary } from "../../log/practice-log";

export interface LogViewHandlers {
  onExportJson: () => void;
  onExportCsv: () => void;
  onClear: () => void;
  onHome: () => void;
}

function accuracyLabel(summary: PracticeLogSummary): string {
  if (summary.accuracy == null) return "—";
  return `${Math.round(summary.accuracy * 100)}%`;
}

export function renderLog(
  el: HTMLElement,
  summary: PracticeLogSummary,
  handlers: LogViewHandlers,
): void {
  el.innerHTML = `
    <h1>ログ</h1>
    <p class="muted">Log</p>
    <div class="status-line">
      セッション ${summary.sessions} · 解答 ${summary.answers} · 正答率 ${accuracyLabel(summary)}
    </div>
    <p class="muted">この端末に保存します。新しい 5,000 件だけ残します。通信がなくても書き出せます。</p>
    <div class="stack">
      <button type="button" class="btn btn-primary" data-action="export-json">Export JSON</button>
      <button type="button" class="btn btn-secondary" data-action="export-csv">Export CSV</button>
      <button type="button" class="btn btn-danger" data-action="clear-log">Clear log</button>
      <button type="button" class="btn btn-secondary" data-action="home">ホームへ</button>
    </div>
  `;

  el.querySelector('[data-action="export-json"]')?.addEventListener("click", handlers.onExportJson);
  el.querySelector('[data-action="export-csv"]')?.addEventListener("click", handlers.onExportCsv);
  el.querySelector('[data-action="clear-log"]')?.addEventListener("click", handlers.onClear);
  el.querySelector('[data-action="home"]')?.addEventListener("click", handlers.onHome);
}
