import "./styles.css";
import { createAppUI } from "./app/ui";
import { renderHome } from "./app/views/home";
import { renderSession } from "./app/views/session";
import { renderResult } from "./app/views/result";
import { renderProgress } from "./app/views/progress";
import { loadLearningContent } from "./content/load";
import {
  activateSession,
  createReadySession,
  endSession,
  recordHeardQuestion,
} from "./domain/session";
import {
  mergeHeardIntoProgress,
  resolveStartQuestionId,
} from "./domain/progress";
import type {
  LearningContent,
  LearnerProgress,
  LearningSession,
  Question,
} from "./domain/types";
import { createAudioCache } from "./audio/cache";
import { createAudioPlayer } from "./audio/player";
import {
  createProgressRepository,
  createSessionRepository,
} from "./storage/idb";

function newId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `s-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sortedQuestions(content: LearningContent): Question[] {
  return [...content.items].sort((a, b) => a.order - b.order);
}

function questionById(content: LearningContent, id: string | null): Question | null {
  if (!id) return null;
  return content.items.find((q) => q.id === id) ?? null;
}

function nextAfter(content: LearningContent, currentId: string): string | null {
  const sorted = sortedQuestions(content);
  const idx = sorted.findIndex((q) => q.id === currentId);
  if (idx < 0 || idx >= sorted.length - 1) return sorted[0]?.id ?? null;
  return sorted[idx + 1]!.id;
}

async function registerServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  } catch (err) {
    console.warn("Service worker registration failed", err);
  }
}

async function boot(): Promise<void> {
  await registerServiceWorker();

  const root = document.querySelector<HTMLElement>("#app");
  if (!root) throw new Error("#app not found");

  const ui = createAppUI(root);
  const sessions = createSessionRepository();
  const progressRepo = createProgressRepository();
  const audioCache = createAudioCache();
  const player = createAudioPlayer();

  let content: LearningContent | null = null;
  let progress: LearnerProgress | null = null;
  let session: LearningSession | null = null;
  let currentQuestion: Question | null = null;
  let lastEndedSession: LearningSession | null = null;
  let preparing = false;
  let cacheReady = false;
  let cacheProgress = { ready: 0, total: 0 };
  let cacheMessage = "";
  let homeError: string | null = null;
  let sessionMessage = "再生・次へ・終了で操作できます";

  const audioUrls = () => (content ? content.items.map((q) => q.audioUrl) : []);

  const refreshHome = () => {
    renderHome(
      ui.mounts.home,
      {
        content,
        progress,
        cacheReady,
        cacheProgress,
        cacheMessage,
        preparing,
        error: homeError,
      },
      {
        onPrepareAudio: () => void prepareAudio(),
        onStart: () => void startSession(),
        onOpenProgress: () => {
          renderProgress(
            ui.mounts.progress,
            {
              message:
                "累計進捗の詳細表示は次のユーザーストーリーで実装します。ホームの続き位置を参照してください。",
            },
            { onHome: () => ui.show("home") },
          );
          ui.show("progress");
        },
      },
    );
  };

  const refreshSession = () => {
    renderSession(
      ui.mounts.session,
      {
        session,
        current: currentQuestion,
        playing: player.isPlaying(),
        message: sessionMessage,
      },
      {
        onPlay: () => void onPlay(),
        onPause: () => onPause(),
        onNext: () => void onNext(),
        onEnd: () => void onEnd(),
      },
    );
  };

  const refreshResult = () => {
    renderResult(
      ui.mounts.result,
      { session: lastEndedSession },
      {
        onHome: () => {
          refreshHome();
          ui.show("home");
        },
        onResume: () => void startSession(),
      },
    );
  };

  async function reloadProgress(): Promise<void> {
    if (!content) return;
    progress = await progressRepo.get(content.id);
  }

  async function updateCacheStatus(): Promise<void> {
    const urls = audioUrls();
    cacheProgress = await audioCache.cachedCount(urls);
    cacheReady = await audioCache.isCached(urls);
  }

  async function prepareAudio(): Promise<void> {
    if (!content) return;
    preparing = true;
    homeError = null;
    cacheMessage = "音声を端末に保存しています…";
    refreshHome();
    const result = await audioCache.ensureCached(audioUrls());
    preparing = false;
    await updateCacheStatus();
    if (result.ok) {
      cacheMessage = "音声の準備が完了しました。学習を開始できます。";
    } else {
      cacheMessage = "";
      homeError = result.message;
    }
    refreshHome();
  }

  async function loadCurrentAudio(): Promise<void> {
    if (!currentQuestion) return;
    await player.load(currentQuestion.audioUrl);
  }

  async function persistSession(): Promise<void> {
    if (!session) return;
    await sessions.save(session);
  }

  async function startSession(): Promise<void> {
    if (!content) return;
    await updateCacheStatus();
    if (!cacheReady) {
      homeError = "先に「音声を用意する」を完了してください。";
      refreshHome();
      return;
    }

    await reloadProgress();
    const cursor = resolveStartQuestionId(content, progress);
    const ready = createReadySession(newId(), content.id, new Date().toISOString(), cursor);
    session = activateSession(ready);
    currentQuestion = questionById(content, cursor);
    sessionMessage = "再生を押して聞き流しを開始";
    await persistSession();
    try {
      await loadCurrentAudio();
    } catch (err) {
      sessionMessage = err instanceof Error ? err.message : "音声の読み込みに失敗しました";
    }
    refreshSession();
    ui.show("session");
  }

  async function markHeardCurrent(): Promise<void> {
    if (!session || !content || !currentQuestion) return;
    if (session.heardQuestionIds.includes(currentQuestion.id)) return;
    const nextCursor = nextAfter(content, currentQuestion.id);
    session = recordHeardQuestion(session, currentQuestion.id, nextCursor);
    await persistSession();
  }

  async function onPlay(): Promise<void> {
    try {
      await player.play();
      await markHeardCurrent();
      sessionMessage = "再生中";
    } catch (err) {
      sessionMessage = err instanceof Error ? err.message : "再生に失敗しました";
    }
    refreshSession();
  }

  function onPause(): void {
    player.pause();
    sessionMessage = "一時停止中";
    refreshSession();
  }

  async function onNext(): Promise<void> {
    if (!content || !currentQuestion || !session) return;
    player.pause();
    await markHeardCurrent();
    const nextId = nextAfter(content, currentQuestion.id);
    currentQuestion = questionById(content, nextId);
    session = {
      ...session,
      cursorQuestionId: nextId,
    };
    await persistSession();
    try {
      await loadCurrentAudio();
      sessionMessage = "次の問題を読み込みました";
    } catch (err) {
      sessionMessage = err instanceof Error ? err.message : "次の音声の読み込みに失敗";
    }
    refreshSession();
  }

  async function onEnd(): Promise<void> {
    if (!session || !content) return;
    player.pause();
    await markHeardCurrent();
    const ended = endSession(session, new Date().toISOString());
    session = ended;
    await sessions.save(ended);

    const updated = mergeHeardIntoProgress(
      progress,
      content.id,
      ended.heardQuestionIds,
      sortedQuestions(content),
      new Date().toISOString(),
    );
    await progressRepo.save(updated);
    progress = updated;
    await updateCacheStatus();

    lastEndedSession = ended;
    session = null;
    currentQuestion = null;
    refreshResult();
    refreshHome();
    ui.show("result");
  }

  // Interrupt persistence: save cursor when tab hides
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && session?.status === "active") {
      void persistSession();
    }
  });

  try {
    content = await loadLearningContent();
    await reloadProgress();
    await updateCacheStatus();
    if (!cacheReady) {
      cacheMessage = "学習開始前に音声を端末へ用意してください。";
    }
  } catch (err) {
    homeError = err instanceof Error ? err.message : "コンテンツの読み込みに失敗しました";
  }

  refreshHome();
  ui.show("home");
}

void boot();
