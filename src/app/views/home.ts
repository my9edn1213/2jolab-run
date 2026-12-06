import type { LearningContent, LearnerProgress } from "../../domain/types";
import { resolveStartQuestionId } from "../../domain/progress";
import { escapeHtml } from "../html";

export interface HomeViewModel {
  content: LearningContent | null;
  progress: LearnerProgress | null;
  cacheReady: boolean;
  cacheProgress: { ready: number; total: number };
  cacheMessage: string;
  preparing: boolean;
  error: string | null;
}

export interface HomeViewHandlers {
  onPrepareAudio: () => void;
  onStart: () => void;
  onOpenProgress: () => void;
}

export function renderHome(
  el: HTMLElement,
  model: HomeViewModel,
  handlers: HomeViewHandlers,
): void {
  const title = model.content?.title ?? "読み込み中…";
  const nextId = model.content
    ? resolveStartQuestionId(model.content, model.progress)
    : null;
  const completed = model.progress?.completedQuestionIds.length ?? 0;
  const total = model.content?.items.length ?? 0;
  const canStart = Boolean(model.content) && model.cacheReady && !model.preparing;

  el.innerHTML = `
    <p class="brand">2jolab Run</p>
    <h1>走りながらリスニング</h1>
    <p>${escapeHtml(title)}</p>
    <p class="muted">問題の音声が終わると、エー／ビー／シーで答えられます。画面のボタンでも答えられます。</p>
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
      <button type="button" class="btn btn-secondary" data-action="progress">
        進捗を見る
      </button>
    </div>
    <p class="about-footer">
      <a href="https://github.com/my9edn1213/2jolab-run#built-with-grok" target="_blank" rel="noopener noreferrer">About / Built with Grok Bot + Grok Build</a>
    </p>
  `;

  el.querySelector('[data-action="prepare"]')?.addEventListener("click", handlers.onPrepareAudio);
  el.querySelector('[data-action="start"]')?.addEventListener("click", handlers.onStart);
  el.querySelector('[data-action="progress"]')?.addEventListener("click", handlers.onOpenProgress);
}
