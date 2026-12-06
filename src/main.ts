import "./styles.css";
import { createAppUI } from "./app/ui";
import { renderHome } from "./app/views/home";
import { renderProgress } from "./app/views/progress";
import { renderResult, type ResultAnswerRow } from "./app/views/result";
import { renderSession } from "./app/views/session";
import { shouldAutoplayAfter } from "./audio/advance";
import { createAudioCache } from "./audio/cache";
import { createGradeCue } from "./audio/grade-cue";
import { createAudioPlayer } from "./audio/player";
import { loadLearningContent } from "./content/load";
import { gradeAnswer } from "./domain/grade";
import { mergeHeardIntoProgress, resolveStartQuestionId } from "./domain/progress";
import {
  activateSession,
  createReadySession,
  endSession,
  recordHeardQuestion,
} from "./domain/session";
import type {
  AnswerInputMethod,
  Choice,
  LearnerProgress,
  LearningContent,
  LearningSession,
  Question,
  QuestionAnswer,
} from "./domain/types";
import { collectVoiceChoice, voiceAttemptMessage } from "./speech/collect";
import { createListenCue } from "./speech/cue";
import { createWebSpeechRecognizer } from "./speech/recognizer";
import {
  createAnswerRepository,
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
  const answersRepo = createAnswerRepository();
  const audioCache = createAudioCache();
  const player = createAudioPlayer();
  const gradeCue = createGradeCue();
  const recognizer = createWebSpeechRecognizer();
  const cue = createListenCue();

  let content: LearningContent | null = null;
  let progress: LearnerProgress | null = null;
  let session: LearningSession | null = null;
  let currentQuestion: Question | null = null;
  let lastEndedSession: LearningSession | null = null;
  let lastAnswers: ResultAnswerRow[] = [];
  let preparing = false;
  let cacheReady = false;
  let cacheProgress = { ready: 0, total: 0 };
  let cacheMessage = "";
  let homeError: string | null = null;
  let sessionMessage = "再生を押すと問題が流れます。終わったら、エー／ビー／シーで答えてください。";
  let listening = false;
  let micDenied = false;
  let voiceSupported = recognizer.isSupported();
  let transitioning = false;
  let sessionEpoch = 0;
  let listenAbort: AbortController | null = null;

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
        listening,
        message: sessionMessage,
      },
      {
        onPlay: () => void onPlay(),
        onPause: () => onPause(),
        onChoice: (choice) => void onChoice(choice),
        onSkip: () => void onSkip(),
        onEnd: () => void onEnd(),
      },
    );
  };

  const refreshResult = () => {
    renderResult(
      ui.mounts.result,
      { session: lastEndedSession, answers: lastAnswers },
      {
        onHome: () => {
          refreshHome();
          ui.show("home");
        },
        onResume: () => void startSession(),
      },
    );
  };

  function answerRows(saved: QuestionAnswer[]): ResultAnswerRow[] {
    return saved.map((answer) => {
      const question = content ? questionById(content, answer.questionId) : null;
      const correctChoice = question?.correctChoice ?? null;
      return {
        label: question?.promptLabel || answer.questionId,
        choice: answer.choice,
        correctChoice,
        correct: gradeAnswer(answer.choice, correctChoice),
        transcript: question?.transcript ?? null,
        inputMethod: answer.inputMethod,
        answeredAt: answer.answeredAt,
      };
    });
  }

  function interruptListening(): void {
    sessionEpoch += 1;
    listenAbort?.abort();
    listenAbort = null;
    recognizer.abort();
    listening = false;
  }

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
    if (transitioning) return;
    await updateCacheStatus();
    if (!cacheReady) {
      homeError = "先に「音声を用意する」を完了してください。";
      refreshHome();
      return;
    }

    interruptListening();
    micDenied = false;
    voiceSupported = recognizer.isSupported();
    await reloadProgress();
    const cursor = resolveStartQuestionId(content, progress);
    const ready = createReadySession(newId(), content.id, new Date().toISOString(), cursor);
    session = activateSession(ready);
    currentQuestion = questionById(content, cursor);
    sessionMessage = voiceSupported
      ? "再生を押すと問題が流れます。終わったら、エー／ビー／シーで答えてください。"
      : "再生を押すと問題が流れます。このブラウザでは画面のボタンで解答してください。";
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

  async function advanceToNext(autoplay: boolean): Promise<void> {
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
    } catch (err) {
      sessionMessage = err instanceof Error ? err.message : "次の音声の読み込みに失敗";
      refreshSession();
      return;
    }
    if (!autoplay) {
      sessionMessage = "次の問題です。再生を押してください。";
      refreshSession();
      return;
    }
    try {
      await player.play();
      await markHeardCurrent();
      sessionMessage = "再生中";
    } catch (err) {
      sessionMessage =
        err instanceof Error
          ? err.message
          : "次の問題の再生が止められました。再生ボタンを押してください。";
    }
    refreshSession();
  }

  async function saveAndAdvance(choice: Choice, method: AnswerInputMethod): Promise<void> {
    if (!session || !currentQuestion) return;
    const answer: QuestionAnswer = {
      id: newId(),
      sessionId: session.id,
      questionId: currentQuestion.id,
      choice,
      inputMethod: method,
      answeredAt: new Date().toISOString(),
    };
    try {
      await answersRepo.save(answer);
    } catch (err) {
      sessionMessage = err instanceof Error ? err.message : "解答の保存に失敗しました";
      refreshSession();
      return;
    }
    const correct = gradeAnswer(choice, currentQuestion.correctChoice);
    if (correct != null) {
      try {
        await gradeCue.play(correct);
      } catch {
        // The tone is a hint. A failed cue still keeps the saved answer.
      }
    }
    await advanceToNext(shouldAutoplayAfter(method));
  }

  async function withTransition(task: () => Promise<void>): Promise<void> {
    if (transitioning) return;
    transitioning = true;
    interruptListening();
    player.pause();
    try {
      await task();
    } finally {
      transitioning = false;
    }
  }

  async function onPlay(): Promise<void> {
    if (transitioning) return;
    interruptListening();
    try {
      await player.play();
      if (transitioning) return;
      await markHeardCurrent();
      if (transitioning) return;
      sessionMessage = "再生中";
    } catch (err) {
      if (transitioning) return;
      sessionMessage = err instanceof Error ? err.message : "再生に失敗しました";
    }
    if (!transitioning) refreshSession();
  }

  function onPause(): void {
    if (transitioning) return;
    interruptListening();
    player.pause();
    sessionMessage = "一時停止しました。再生でもう一度聞くか、A / B / C を押してください。";
    refreshSession();
  }

  function onChoice(choice: Choice): void {
    void withTransition(() => saveAndAdvance(choice, "button"));
  }

  function onSkip(): void {
    void withTransition(() => advanceToNext(shouldAutoplayAfter("skip")));
  }

  async function beginListening(questionId: string, epoch: number): Promise<void> {
    if (epoch !== sessionEpoch || currentQuestion?.id !== questionId) return;
    if (!session || session.status !== "active" || transitioning) return;

    if (!voiceSupported || micDenied) {
      listening = false;
      sessionMessage = micDenied
        ? "マイクは使えません。画面の A / B / C を押すか、スキップしてください。"
        : "このブラウザでは音声認識を使えないため、画面の A / B / C を押すか、スキップしてください。";
      refreshSession();
      return;
    }

    const controller = new AbortController();
    listenAbort = controller;
    const result = await collectVoiceChoice(recognizer, {
      signal: controller.signal,
      beforeListen: () => cue.play(),
      onAttempt: (info) => {
        if (epoch !== sessionEpoch) return;
        listening = info.phase === "listening";
        sessionMessage = voiceAttemptMessage(info);
        refreshSession();
      },
    });

    if (epoch !== sessionEpoch || transitioning) return;
    listening = false;

    if (result.status === "accepted") {
      await withTransition(() => saveAndAdvance(result.choice, "voice"));
      return;
    }
    if (result.status === "denied") {
      micDenied = true;
      sessionMessage =
        "マイクの使用が拒否されました。画面の A / B / C ボタンで解答するか、スキップしてください。";
      refreshSession();
      return;
    }
    if (result.status === "unavailable") {
      voiceSupported = false;
      sessionMessage =
        "音声認識を使えないため、画面の A / B / C ボタンで解答するか、スキップしてください。";
      refreshSession();
      return;
    }
    if (result.status === "fallback") {
      sessionMessage = voiceAttemptMessage({
        phase: "fallback",
        failures: result.failures,
        reason: result.reason,
      });
      refreshSession();
    }
  }

  player.onEnded(() => {
    if (!session || session.status !== "active" || !currentQuestion) return;
    if (document.visibilityState === "hidden") {
      listening = false;
      sessionMessage =
        "問題が終わりました。戻ったら A / B / C を押すか、再生してもう一度聞いてください。";
      refreshSession();
      return;
    }
    const questionId = currentQuestion.id;
    const epoch = sessionEpoch;
    void beginListening(questionId, epoch);
  });

  async function onEnd(): Promise<void> {
    if (!session || !content || transitioning) return;
    transitioning = true;
    interruptListening();
    player.pause();
    try {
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

      const saved = await answersRepo.listBySession(ended.id);
      lastAnswers = answerRows(saved);
      lastEndedSession = ended;
      session = null;
      currentQuestion = null;
      listening = false;
      refreshResult();
      refreshHome();
      ui.show("result");
    } finally {
      transitioning = false;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    if (listening) {
      interruptListening();
      sessionMessage = "マイクを止めました。戻ったら再生するか、A / B / C を押してください。";
      refreshSession();
    }
    if (session?.status === "active") {
      void persistSession();
    }
  });

  window.addEventListener("hashchange", () => {
    if (ui.getCurrent() !== "session") {
      interruptListening();
      player.pause();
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
