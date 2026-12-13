import type { AccuracyBar, DailyChart, HrBandChart } from "../../log/charts";
import { escapeHtml } from "../html";

const WIDTH = 320;
const HEIGHT = 160;
const TOP = 18;
const BOTTOM = 34;
const PLOT = HEIGHT - TOP - BOTTOM;

/** A dependency-free SVG bar chart of accuracy. Bars without answers are drawn as a faint stub. */
export function accuracyBarsSvg(bars: readonly AccuracyBar[], options: { title: string; highlightId?: string | null }): string {
  const slot = WIDTH / Math.max(1, bars.length);
  const barWidth = Math.min(44, slot * 0.6);
  const parts = bars.map((bar, index) => {
    const x = index * slot + (slot - barWidth) / 2;
    const cx = index * slot + slot / 2;
    const value = bar.accuracyPercent ?? 0;
    const h = bar.count === 0 ? 2 : Math.max(2, (value / 100) * PLOT);
    const y = TOP + PLOT - h;
    const best = options.highlightId != null && bar.id === options.highlightId;
    const cls = bar.count === 0 ? "chart-bar is-empty" : best ? "chart-bar is-best" : "chart-bar";
    const valueText = bar.accuracyPercent == null ? "—" : `${bar.accuracyPercent}%`;
    return `
      <g data-bar="${escapeHtml(bar.id)}"${best ? ' data-best="true"' : ""}>
        <title>${escapeHtml(`${bar.label}: ${valueText}（${bar.count}問）`)}</title>
        <rect class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${h.toFixed(1)}" rx="3" />
        <text class="chart-value" x="${cx.toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle">${escapeHtml(valueText)}</text>
        <text class="chart-label" x="${cx.toFixed(1)}" y="${HEIGHT - BOTTOM + 14}" text-anchor="middle">${escapeHtml(bar.label)}</text>
        <text class="chart-count" x="${cx.toFixed(1)}" y="${HEIGHT - BOTTOM + 28}" text-anchor="middle">${bar.count}問</text>
      </g>`;
  });
  return `
    <svg class="chart" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeHtml(options.title)}" preserveAspectRatio="xMidYMid meet">
      <line class="chart-axis" x1="0" y1="${TOP + PLOT}" x2="${WIDTH}" y2="${TOP + PLOT}" />
      ${parts.join("")}
    </svg>`;
}

export function hrBandChartHtml(chart: HrBandChart): string {
  if (chart.total === 0) {
    return `
      <section class="chart-block" data-chart="hr-band">
        <h2>心拍帯別の正答率</h2>
        <p class="muted" data-role="chart-empty">心拍計をつないで答えると、ここに心拍帯ごとの正答率が出ます。</p>
      </section>`;
  }
  const best = chart.bars.find((bar) => bar.id === chart.bestId);
  const note = best
    ? `<p class="muted" data-role="best-band">いちばん正答率が高いのは <strong>${escapeHtml(best.label)} bpm</strong>（${best.accuracyPercent}%・${best.count}問）${best.count < 3 ? "。まだ少ないので目安です" : ""}。</p>`
    : "";
  return `
    <section class="chart-block" data-chart="hr-band">
      <h2>心拍帯別の正答率</h2>
      ${accuracyBarsSvg(chart.bars, { title: "心拍帯別の正答率", highlightId: chart.bestId })}
      ${note}
      <p class="muted">心拍つきで採点した解答 ${chart.total}問から計算しています。</p>
    </section>`;
}

export function dailyChartHtml(chart: DailyChart): string {
  if (chart.bars.length === 0) {
    return `
      <section class="chart-block" data-chart="daily">
        <h2>日別の正答率推移</h2>
        <p class="muted" data-role="chart-empty">答えた日がたまると、ここに日ごとの正答率が出ます。</p>
      </section>`;
  }
  return `
    <section class="chart-block" data-chart="daily">
      <h2>日別の正答率推移</h2>
      ${accuracyBarsSvg(chart.bars, { title: "日別の正答率推移" })}
      <p class="muted">答えた直近${chart.bars.length}日（合計${chart.total}問）。スキップは含みません。</p>
    </section>`;
}
