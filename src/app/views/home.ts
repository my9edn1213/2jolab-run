import type { LearningContent, LearnerProgress } from "../../domain/types";
import { resolvePlaylistStart } from "../../content/packs";
import { escapeHtml } from "../html";
import { PLAYBACK_SPEEDS, formatSpeed } from "../../audio/speed";

export interface HeartHomeState {
  supported: boolean;
  connected: boolean;
  status: string;
  age: number;
  hrMaxOverride: number | null;
  cuesEnabled: boolean;
  targetText: string;
  /** The target in use, for the settings block. */
  target?: { bpm: number; kindLabel: string; detail: string; canReset: boolean };
}

export interface HomeViewModel {
  content: LearningContent | null;
  progress: LearnerProgress | null;
  cacheReady: boolean;
  cacheProgress: { ready: number; total: number };
  cacheMessage: string;
  preparing: boolean;
  error: string | null;
  heart?: HeartHomeState;
  gpsEnabled?: boolean;
  /** Keep-screen-on setting. `supported` is false when the browser has no Wake Lock. */
  wakeLock?: { enabled: boolean; supported: boolean };
  /** How many questions are queued for review: those whose latest graded answer was wrong. */
  reviewCount?: number;
  /** Pack choices. The content above is already the chosen playlist. */
  packs?: { options: { id: string; label: string }[]; selected: string };
  /** Playback speed of the questions, such as 1 or 1.15. */
  playbackSpeed?: number;
  /** True when the browser can take play/pause/next from earphone buttons. */
  mediaControlsSupported?: boolean;
}

export interface HomeViewHandlers {
  onPrepareAudio: () => void;
  onStart: () => void;
  onOpenProgress: () => void;
  onOpenLog?: () => void;
  onConnectHeartRate?: () => void;
  onDisconnectHeartRate?: () => void;
  onHeartAge?: (age: number) => void;
  onHeartMax?: (hrMax: number | null) => void;
  onHeartCues?: (enabled: boolean) => void;
  onGpsToggle?: (enabled: boolean) => void;
  onWakeLockToggle?: (enabled: boolean) => void;
  onStartReview?: () => void;
  onHeartTargetReset?: () => void;
  onPackChange?: (packId: string) => void;
  onSpeedChange?: (speed: number) => void;
}

export function renderHome(
  el: HTMLElement,
  model: HomeViewModel,
  handlers: HomeViewHandlers,
): void {
  const title = model.content?.title ?? "読み込み中…";
  const nextId = model.content
    ? resolvePlaylistStart(model.content, model.progress)
    : null;
  const playlistIds = new Set(model.content?.items.map((item) => item.id) ?? []);
  const completed = (model.progress?.completedQuestionIds ?? []).filter((id) => playlistIds.has(id)).length;
  const total = model.content?.items.length ?? 0;
  const canStart = Boolean(model.content) && model.cacheReady && !model.preparing;

  el.innerHTML = `
    <p class="brand">2jolab Run</p>
    <h1>走りながらリスニング</h1>
    <p>${escapeHtml(title)}</p>
    <p class="muted">問題の音声が終わると、エー／ビー／シーで答えられます。画面のボタンでも答えられます。</p>
    ${packBlock(model.packs)}
    ${speedBlock(model.playbackSpeed)}
    <div class="status-line">
      続き位置: ${escapeHtml(nextId ?? "—")} / 進捗 ${completed}/${total}
    </div>
    <div class="status-line">
      音声キャッシュ: ${model.cacheProgress.ready}/${model.cacheProgress.total}
      ${model.cacheReady ? "（準備完了）" : "（未完了）"}
    </div>
    ${model.cacheMessage ? `<p class="muted">${escapeHtml(model.cacheMessage)}</p>` : ""}
    ${model.error ? `<p class="status-line" style="color:var(--color-danger)">${escapeHtml(model.error)}</p>` : ""}
    <div class="stack" style="margin-top:1rem">
      <button type="button" class="btn btn-secondary" data-action="prepare" ${model.preparing ? "disabled" : ""}>
        ${model.preparing ? "音声を用意中…" : "音声を用意する"}
      </button>
      <button type="button" class="btn btn-primary" data-action="start" ${canStart ? "" : "disabled"}>
        学習を開始
      </button>
      ${reviewBlock(model.reviewCount, model.preparing)}
      <button type="button" class="btn btn-secondary" data-action="progress">
        進捗を見る
      </button>
      <button type="button" class="btn btn-secondary" data-action="log">
        ログ
      </button>
    </div>
    ${earphoneBlock(model.mediaControlsSupported)}
    ${gpsBlock(model.gpsEnabled)}
    ${wakeLockBlock(model.wakeLock)}
    ${heartBlock(model.heart)}
    <p class="about-footer">
      <a href="https://github.com/my9edn1213/2jolab-run#built-with-grok" target="_blank" rel="noopener noreferrer">About / Built with Grok Bot + Grok Build</a>
    </p>
  `;

  el.querySelector('[data-action="prepare"]')?.addEventListener("click", handlers.onPrepareAudio);
  el.querySelector('[data-action="start"]')?.addEventListener("click", handlers.onStart);
  el.querySelector('[data-action="progress"]')?.addEventListener("click", handlers.onOpenProgress);
  el.querySelector('[data-action="review"]')?.addEventListener("click", () => handlers.onStartReview?.());
  el.querySelector('[data-action="hr-target-reset"]')?.addEventListener("click", () => {
    handlers.onHeartTargetReset?.();
  });
  el.querySelector<HTMLInputElement>('[data-field="wake-lock"]')?.addEventListener("change", (event) => {
    handlers.onWakeLockToggle?.((event.target as HTMLInputElement).checked);
  });
  el.querySelector('[data-action="log"]')?.addEventListener("click", () => handlers.onOpenLog?.());
  el.querySelector('[data-action="hr-connect"]')?.addEventListener("click", () => {
    handlers.onConnectHeartRate?.();
  });
  el.querySelector('[data-action="hr-disconnect"]')?.addEventListener("click", () => {
    handlers.onDisconnectHeartRate?.();
  });
  el.querySelector<HTMLInputElement>('[data-field="hr-age"]')?.addEventListener("change", (event) => {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isFinite(value)) handlers.onHeartAge?.(value);
  });
  el.querySelector<HTMLInputElement>('[data-field="hr-max"]')?.addEventListener("change", (event) => {
    const text = (event.target as HTMLInputElement).value.trim();
    handlers.onHeartMax?.(text === "" ? null : Number(text));
  });
  el.querySelector<HTMLSelectElement>('[data-field="pack"]')?.addEventListener("change", (event) => {
    handlers.onPackChange?.((event.target as HTMLSelectElement).value);
  });
  el.querySelector<HTMLSelectElement>('[data-field="speed"]')?.addEventListener("change", (event) => {
    handlers.onSpeedChange?.(Number((event.target as HTMLSelectElement).value));
  });
  el.querySelector<HTMLInputElement>('[data-field="gps-enabled"]')?.addEventListener("change", (event) => {
    handlers.onGpsToggle?.((event.target as HTMLInputElement).checked);
  });
  el.querySelector<HTMLInputElement>('[data-field="hr-cues"]')?.addEventListener("change", (event) => {
    handlers.onHeartCues?.((event.target as HTMLInputElement).checked);
  });
}

function packBlock(packs: HomeViewModel["packs"]): string {
  if (!packs || packs.options.length < 2) return "";
  const options = packs.options
    .map(
      (option) =>
        `<option value="${escapeHtml(option.id)}" ${option.id === packs.selected ? "selected" : ""}>${escapeHtml(option.label)}</option>`,
    )
    .join("");
  return `
    <label class="field-label">問題パック
      <select data-field="pack">${options}</select>
    </label>
    <p class="muted">「すべて」は最初の5問のあとに新しいパックが続きます。パックを変えたら音声を用意し直してください。</p>`;
}

function speedBlock(speed: number | undefined): string {
  if (speed === undefined) return "";
  const options = PLAYBACK_SPEEDS.map(
    (value) => `<option value="${value}" ${value === speed ? "selected" : ""}>${formatSpeed(value)}</option>`,
  ).join("");
  return `
    <label class="field-label">再生速度
      <select data-field="speed">${options}</select>
    </label>`;
}

function earphoneBlock(supported: boolean | undefined): string {
  if (supported === undefined) return "";
  return `
    <section class="heart-setup" data-role="earphone">
      <h2>イヤホンで操作</h2>
      <p class="muted">${
        supported
          ? "学習中は Bluetooth イヤホンのボタンで操作できます。再生／一時停止、次へ＝スキップ、前へ＝いまの問題を最初から。"
          : "このブラウザはイヤホンのボタン操作に対応していません。画面のボタンで操作してください。"
      }</p>
    </section>`;
}

function reviewBlock(count: number | undefined, preparing: boolean): string {
  if (count === undefined) return "";
  const note =
    count > 0
      ? ""
      : `<p class="muted" data-role="review-empty">間違えた問題はありません。答えをまちがえると、ここにたまります。復習で正解すると消えます。</p>`;
  return `
      <button type="button" class="btn btn-secondary" data-action="review" ${count > 0 && !preparing ? "" : "disabled"}>
        間違えた問題を復習（${count}問）
      </button>
      ${note}`;
}

function wakeLockBlock(wake: HomeViewModel["wakeLock"]): string {
  if (!wake) return "";
  return `
    <section class="heart-setup">
      <h2>画面を消さない</h2>
      <p class="muted">学習中は画面が暗くならないようにします。一時停止や終了で元に戻ります。${wake.supported ? "" : "このブラウザでは使えないため、画面は通常どおり消えます。"}</p>
      <label class="field-check">
        <input data-field="wake-lock" type="checkbox" ${wake.enabled ? "checked" : ""} ${wake.supported ? "" : "disabled"} />
        学習中は画面をつけたままにする
      </label>
    </section>`;
}

function gpsBlock(enabled: boolean | undefined): string {
  if (enabled === undefined) return "";
  return `
    <section class="heart-setup">
      <h2>走行距離</h2>
      <p class="muted">学習中にスマホのGPSで距離を測ります。位置情報を許可しなくても学習できます。</p>
      <label class="field-check">
        <input data-field="gps-enabled" type="checkbox" ${enabled ? "checked" : ""} />
        GPSで距離を測る
      </label>
    </section>`;
}

function targetBlock(heart: HeartHomeState): string {
  const target = heart.target;
  if (!target) return `<p class="muted">${escapeHtml(heart.targetText)}</p>`;
  return `
      <div class="target-box" data-role="hr-target">
        <p class="status-line">いま使っている目標: <strong>${target.bpm} bpm</strong></p>
        <p class="muted">${escapeHtml(target.kindLabel)}</p>
        <p class="muted">${escapeHtml(target.detail)}</p>
        <button type="button" class="btn btn-secondary" data-action="hr-target-reset" ${target.canReset ? "" : "disabled"}>
          標準の60%に戻す
        </button>
        <p class="muted">戻しても、これまでの解答は消えません。これから貯めた解答であなたの帯を探し直します。</p>
      </div>`;
}

function heartBlock(heart: HeartHomeState | undefined): string {
  if (!heart) return "";
  const connectLabel = heart.connected ? "接続中" : "心拍を接続";
  return `
    <section class="heart-setup">
      <h2>学習フィット</h2>
      <p class="muted">Garmin の心拍配信、Xiaomi の心拍共有、チェストストラップなど、標準の心拍サービスに接続できます。つながなくても学習できます。</p>
      <p class="status-line">${escapeHtml(heart.status)}</p>
      ${targetBlock(heart)}
      <label class="field-label">年齢
        <input data-field="hr-age" type="number" min="10" max="100" inputmode="numeric" value="${heart.age}" />
      </label>
      <label class="field-label">最大心拍（空欄なら 220−年齢）
        <input data-field="hr-max" type="number" min="80" max="230" inputmode="numeric" placeholder="自動" value="${heart.hrMaxOverride ?? ""}" />
      </label>
      <label class="field-check">
        <input data-field="hr-cues" type="checkbox" ${heart.cuesEnabled ? "checked" : ""} />
        問題のあいだにペースの音声を出す
      </label>
      <button type="button" class="btn btn-secondary" data-action="hr-connect" ${heart.supported && !heart.connected ? "" : "disabled"}>
        ${connectLabel}
      </button>
      ${heart.connected ? `<button type="button" class="btn btn-secondary" data-action="hr-disconnect">切断</button>` : ""}
    </section>`;
}
