import type { ProgressSummary } from "../../domain/types";
import { formatDistance } from "../../distance/distance";
import { escapeHtml } from "../html";
import type { DailyChart, HrBandChart } from "../../log/charts";
import { dailyChartHtml, hrBandChartHtml } from "./charts";

export interface ProgressViewModel {
  summary: ProgressSummary;
  /** Shown when the summary could not be read. */
  error?: string | null;
  /** Charts built from the practice log. Left out when absent. */
  charts?: { hrBands: HrBandChart; daily: DailyChart };
}

export interface ProgressViewHandlers {
  onHome: () => void;
  onStart?: () => void;
}

export function renderProgress(
  el: HTMLElement,
  model: ProgressViewModel,
  handlers: ProgressViewHandlers,
): void {
  const { summary } = model;
  const body = model.error
    ? `<p class="status-line" style="color:var(--color-danger)">${escapeHtml(model.error)}</p>`
    : summary.hasAnySession
      ? totalsHtml(summary)
      : `<p class="muted">まだセッションがありません。最初の1回を始めると、ここに累計が出ます。</p>
         <div class="stack" style="margin-top:1rem">
           <button type="button" class="btn btn-primary" data-action="start-first">最初のセッションを始める</button>
         </div>`;

  el.innerHTML = `
    <h1>進捗</h1>
    ${body}
    ${model.error ? "" : chartsHtml(model)}
    <div class="stack" style="margin-top:1rem">
      <button type="button" class="btn btn-secondary" data-action="home">ホームへ</button>
    </div>
  `;
  el.querySelector('[data-action="home"]')?.addEventListener("click", handlers.onHome);
  el.querySelector('[data-action="start-first"]')?.addEventListener("click", () => handlers.onStart?.());
}

function chartsHtml(model: ProgressViewModel): string {
  const charts = model.charts;
  if (!charts) return "";
  const hasData = charts.hrBands.total > 0 || charts.daily.total > 0;
  if (!model.summary.hasAnySession && !hasData) return "";
  return `${dailyChartHtml(charts.daily)}${hrBandChartHtml(charts.hrBands)}`;
}

function totalsHtml(summary: ProgressSummary): string {
  const percent = Math.round(summary.completionRatio * 100);
  const distance =
    summary.measuredSessionCount === 0 ? "未計測" : formatDistance(summary.totalDistanceMeters);
  const distanceNote =
    summary.measuredSessionCount === 0
      ? "位置情報で測れたセッションはまだありません。"
      : `距離を測れたセッション ${summary.measuredSessionCount}/${summary.sessionCount}。測れなかった分は含みません。`;
  return `
    <p>累計の走行距離</p>
    <div class="metric">${escapeHtml(distance)}</div>
    <p class="muted">${escapeHtml(distanceNote)}</p>
    <p>聞いた問題数（延べ）</p>
    <div class="metric metric-small">${summary.totalListenedCount}</div>
    <p class="muted">${summary.sessionCount}セッション</p>
    <p>Part 2 問題の完了</p>
    <div class="metric metric-small">${summary.uniqueCompletedCount}/${summary.totalQuestionCount}</div>
    <p class="muted">${percent}%</p>
    ${packsHtml(summary)}`;
}

function packsHtml(summary: ProgressSummary): string {
  if (!summary.packs || summary.packs.length < 2) return "";
  const rows = summary.packs
    .map(
      (pack) =>
        `<li><span>${escapeHtml(pack.title)}</span><span>${pack.completed}/${pack.total}</span></li>`,
    )
    .join("");
  return `<p>パックごとの完了</p><ul class="zone-list">${rows}</ul>`;
}
