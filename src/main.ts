import "./styles.css";
import { createAppUI } from "./app/ui";
import { renderHome } from "./app/views/home";
import { renderLog } from "./app/views/log";
import { renderProgress } from "./app/views/progress";
import { renderResult, type ResultAnswerRow, type ResultReviewRow } from "./app/views/result";
import { paintFit, renderSession, type FitReadout } from "./app/views/session";
import type { HeartResultSummary } from "./app/views/result";
import { shouldAutoplayAfter } from "./audio/advance";
import { createAudioCache } from "./audio/cache";
import { createGradeCue } from "./audio/grade-cue";
import { createAudioPlayer } from "./audio/player";
import { createMediaControls, describeQuestionMedia } from "./audio/media-session";
import { loadPlaybackSpeed, normalizeSpeed, savePlaybackSpeed } from "./audio/speed";
import { accuracyByHrBand, dailyAccuracy } from "./log/charts";
import { loadLearningContent } from "./content/load";
import {
  ALL_PACKS,
  isKnownPack,
  listPacks,
  loadSelectedPack,
  packLabel,
  resolvePlaylistStart,
  saveSelectedPack,
  selectPack,
} from "./content/packs";
import { weakQuestions } from "./log/weak";
import { buildReview } from "./domain/review";
import { gradeAnswer } from "./domain/grade";
import {
  appendPracticeLog,
  clearPracticeLog,
  downloadTextFile,
  loadPracticeLog,
  practiceLogFilename,
  practiceLogToCsv,
  practiceLogToJson,
  stampSessionDistance,
  stampSessionFitScore,
  summarizePracticeLog,
  type PracticeLogEntry,
} from "./log/practice-log";
import {
  BLUETOOTH_UNAVAILABLE_MESSAGE,
  connectHeartRate,
  heartRateSupported,
  type HeartRateLink,
  type HeartLinkStatus,
} from "./heart/bluetooth";
import { describeFitTarget, answeredSinceReset } from "./heart/target";
import { createWakeLock } from "./screen/wake-lock";
import { loadWakeLockEnabled, saveWakeLockEnabled } from "./screen/settings";
import { fitCuePhrase, speakJapanese } from "./heart/cue";
import { chooseFitTarget, type FitObservation } from "./heart/personalize";
import { fitScore, resolveHrMax } from "./heart/score";
import { loadHeartSettings, saveHeartSettings, type HeartSettings } from "./heart/settings";
import { smoothHeartRate, type TimedBpm } from "./heart/smooth";
import { ZONE_LABEL, accuracyByBand, timeInZones, type HrZone } from "./heart/zones";
import { mergeHeardIntoProgress, summarizeProgress } from "./domain/progress";
import { formatDistance } from "./distance/distance";
import { loadGpsEnabled, saveGpsEnabled } from "./distance/settings";
import { createDistanceTracker, describeTracker } from "./distance/tracker";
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
  const tracker = createDistanceTracker();
  const wake = createWakeLock();
  const media = createMediaControls();

  let content: LearningContent | null = null;
  let progress: LearnerProgress | null = null;
  let session: LearningSession | null = null;
  let currentQuestion: Question | null = null;
  let lastEndedSession: LearningSession | null = null;
  let lastAnswers: ResultAnswerRow[] = [];
  let lastReview: ResultReviewRow[] = [];
  let packId = loadSelectedPack(practiceStorage());
  let lastRawAnswers: QuestionAnswer[] = [];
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
  let questionShownAt = Date.now();
  let heartSettings: HeartSettings = loadHeartSettings();
  let heartLink: HeartRateLink | null = null;
  let heartStatus: HeartLinkStatus = heartRateSupported() ? "idle" : "unsupported";
  let heartDetail = heartRateSupported()
    ? "未接続。心拍なしでも学習できます。"
    : BLUETOOTH_UNAVAILABLE_MESSAGE;
  let heartSamples: TimedBpm[] = [];
  let sessionTrace: { offsetMs: number; bpm: number }[] = [];
  let sessionStartedMs = 0;
  let smoothedBpm: number | null = null;
  let liveScore: number | null = null;
  let fitObservations: FitObservation[] = [];
  let gpsEnabled = loadGpsEnabled();
  let sessionGps = false;
  let wakeEnabled = loadWakeLockEnabled();
  let playbackSpeed: number = loadPlaybackSpeed(practiceStorage());
  player.setPlaybackRate(playbackSpeed);
  /** The questions of a running review, or null for a normal session. */
  let reviewPlaylist: LearningContent | null = null;

  /** The questions to play: the chosen pack, or every pack in order. */
  const playlist = (): LearningContent | null =>
    reviewPlaylist ?? (content ? selectPack(content, packId) : null);
  const audioUrls = () => playlist()?.items.map((q) => q.audioUrl) ?? [];
  const packChoices = () =>
    content
      ? {
          selected: isKnownPack(content, packId) ? packId : ALL_PACKS,
          options: [
            { id: ALL_PACKS, label: packLabel(content, ALL_PACKS) },
            ...listPacks(content).map((pack) => ({ id: pack.id, label: packLabel(content!, pack.id) })),
          ],
        }
      : undefined;

  const refreshHome = () => {
    renderHome(
      ui.mounts.home,
      {
        content: playlist(),
        progress,
        packs: packChoices(),
        cacheReady,
        cacheProgress,
        cacheMessage,
        preparing,
        error: homeError,
        heart: heartHomeState(),
        gpsEnabled,
        wakeLock: { enabled: wakeEnabled, supported: wake.supported },
        reviewCount: weakQuestions(loadPracticeLog(practiceStorage()), content).length,
        playbackSpeed,
        mediaControlsSupported: media.supported,
      },
      {
        onPrepareAudio: () => void prepareAudio(),
        onStart: () => void startSession(),
        onConnectHeartRate: () => void connectSensor(),
        onDisconnectHeartRate: () => disconnectSensor(),
        onHeartAge: (age) => {
          heartSettings = { ...heartSettings, age };
          saveHeartSettings(heartSettings);
          refreshHome();
        },
        onHeartMax: (hrMax) => {
          heartSettings = {
            ...heartSettings,
            hrMaxOverride: hrMax != null && Number.isFinite(hrMax) ? hrMax : null,
          };
          saveHeartSettings(heartSettings);
          refreshHome();
        },
        onHeartCues: (enabled) => {
          heartSettings = { ...heartSettings, cuesEnabled: enabled };
          saveHeartSettings(heartSettings);
        },
        onPackChange: (next) => {
          packId = next;
          saveSelectedPack(practiceStorage(), next);
          homeError = null;
          cacheMessage = "";
          void updateCacheStatus().then(() => {
            if (!cacheReady) cacheMessage = "このパックの音声を用意してから学習を開始してください。";
            refreshHome();
          });
        },
        onGpsToggle: (enabled) => {
          gpsEnabled = enabled;
          saveGpsEnabled(enabled);
        },
        onWakeLockToggle: (enabled) => {
          wakeEnabled = enabled;
          saveWakeLockEnabled(enabled);
        },
        onStartReview: () => void startSession("review"),
        onSpeedChange: (speed) => changeSpeed(speed),
        onHeartTargetReset: () => resetHeartTarget(),
        onOpenLog: () => {
          refreshLog();
          ui.show("log");
        },
        onOpenProgress: () => void openProgress(),
      },
    );
  };

  function changeSpeed(speed: number): void {
    playbackSpeed = normalizeSpeed(speed);
    savePlaybackSpeed(playbackSpeed, practiceStorage());
    player.setPlaybackRate(playbackSpeed);
    if (ui.getCurrent() === "session") refreshSession();
  }

  function packTitleOf(question: Question): string | null {
    if (!content?.packs || content.packs.length === 0) return null;
    const id = question.packId ?? content.packs[0]!.id;
    return content.packs.find((pack) => pack.id === id)?.title ?? null;
  }

  /** Keeps the lock screen and earphone buttons in step with the session. */
  function syncMedia(): void {
    if (!session || session.status !== "active" || !currentQuestion) {
      media.deactivate();
      return;
    }
    if (!media.isActive()) {
      media.activate({
        play: () => void onPlay(),
        pause: () => onPause(),
        nexttrack: () => onSkip(),
        previoustrack: () => void onReplay(),
      });
    }
    media.setInfo(
      describeQuestionMedia({
        promptLabel: currentQuestion.promptLabel || currentQuestion.id,
        packTitle: packTitleOf(currentQuestion),
        review: reviewPlaylist != null,
        artworkBase: import.meta.env.BASE_URL,
      }),
    );
    media.setPlaying(player.isPlaying());
  }

  function resetHeartTarget(): void {
    if (!window.confirm("目標を標準の最大心拍60%に戻しますか？これまでの解答は消えません。")) return;
    heartSettings = { ...heartSettings, targetResetAt: new Date().toISOString() };
    saveHeartSettings(heartSettings);
    fitObservations = [];
    refreshHome();
  }

  async function openProgress(): Promise<void> {
    let error: string | null = null;
    let list: LearningSession[] = [];
    try {
      list = content ? await sessions.listByContent(content.id) : [];
      await reloadProgress();
    } catch (err) {
      error = err instanceof Error ? err.message : "進捗を読み込めませんでした";
    }
    const logRows = loadPracticeLog(practiceStorage());
    renderProgress(
      ui.mounts.progress,
      {
        summary: summarizeProgress(list, progress, content),
        error,
        charts: { hrBands: accuracyByHrBand(logRows), daily: dailyAccuracy(logRows, { maxDays: 14 }) },
      },
      {
        onHome: () => {
          refreshHome();
          ui.show("home");
        },
        onStart: () => {
          refreshHome();
          ui.show("home");
          void startSession();
        },
      },
    );
    ui.show("progress");
  }

  function distanceLine(): string {
    if (!sessionGps) return "";
    const result = tracker.getResult();
    return describeTracker(
      tracker.getState(),
      result,
      result.meters == null ? "" : formatDistance(result.meters),
    );
  }

  /** The session with the distance measured so far. Unchanged when GPS is off. */
  function withDistance(value: LearningSession): LearningSession {
    if (!sessionGps) return value;
    const result = tracker.getResult();
    return { ...value, distanceMeters: result.meters, distanceStatus: result.status };
  }

  tracker.onChange(() => {
    // Update the one line in place so the answer buttons are not redrawn on every fix.
    const line = ui.mounts.session.querySelector('[data-role="distance"]');
    if (line) line.textContent = distanceLine();
    else if (session?.status === "active") refreshSession();
  });

  const refreshSession = () => {
    renderSession(
      ui.mounts.session,
      {
        session,
        current: currentQuestion,
        playing: player.isPlaying(),
        listening,
        message: sessionMessage,
        fit: currentFit(),
        review: reviewPlaylist != null,
        distanceText: distanceLine(),
        playbackSpeed,
      },
      {
        onPlay: () => void onPlay(),
        onPause: () => onPause(),
        onChoice: (choice) => void onChoice(choice),
        onSkip: () => void onSkip(),
        onEnd: () => void onEnd(),
        onSpeedChange: (speed) => changeSpeed(speed),
      },
    );
    syncMedia();
  };

  const refreshLog = () => {
    renderLog(ui.mounts.log, summarizePracticeLog(loadPracticeLog(practiceStorage())), {
      onExportJson: () => exportPractice("json"),
      onExportCsv: () => exportPractice("csv"),
      onClear: () => {
        if (!window.confirm("この端末の練習ログを消しますか？")) return;
        clearPracticeLog(practiceStorage());
        refreshLog();
      },
      onHome: () => {
        refreshHome();
        ui.show("home");
      },
    });
  };

  const refreshResult = () => {
    renderResult(
      ui.mounts.result,
      {
        session: lastEndedSession,
        answers: lastAnswers,
        review: lastReview,
        heart: heartResult(lastEndedSession, lastRawAnswers),
      },
      {
        onHome: () => {
          refreshHome();
          ui.show("home");
        },
        onResume: () => void startSession(),
      },
    );
  };

  function practiceStorage(): Storage | null {
    try {
      return typeof localStorage === "undefined" ? null : localStorage;
    } catch {
      return null;
    }
  }

  function recordPracticeAnswer(
    answer: QuestionAnswer,
    questionText: string,
    correctAnswer: QuestionAnswer["choice"] | null,
  ): void {
    const entry: PracticeLogEntry = {
      timestamp: answer.answeredAt,
      sessionId: answer.sessionId,
      questionId: answer.questionId,
      questionText,
      correctAnswer,
      userAnswer: answer.choice,
      inputMethod: answer.inputMethod === "voice" ? "voice" : "tap",
      correct: answer.correct ?? null,
      responseTimeMs: answer.responseTimeMs ?? 0,
      heartRateBpm: answer.heartRateBpm ?? null,
      sessionFitScore: null,
    };
    appendPracticeLog(entry, practiceStorage());
  }

  function exportPractice(extension: "json" | "csv"): void {
    const rows = loadPracticeLog(practiceStorage());
    const filename = practiceLogFilename(new Date(), extension);
    if (extension === "csv") {
      downloadTextFile(filename, practiceLogToCsv(rows), "text/csv;charset=utf-8");
      return;
    }
    downloadTextFile(filename, practiceLogToJson(rows), "application/json");
  }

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
        choices: question?.choices ?? null,
      };
    });
  }

  function reviewRows(heardQuestionIds: string[], saved: QuestionAnswer[]): ResultReviewRow[] {
    return buildReview(heardQuestionIds, saved, content).map((entry) => {
      if (entry.answer) {
        return { kind: "answer" as const, ...answerRows([entry.answer])[0]! };
      }
      return {
        kind: "skip" as const,
        label: entry.question?.promptLabel || entry.questionId,
        transcript: entry.question?.transcript ?? null,
        choices: entry.question?.choices ?? null,
        correctChoice: entry.question?.correctChoice ?? null,
      };
    });
  }

  function currentHrMax(): number {
    return resolveHrMax(heartSettings.age, heartSettings.hrMaxOverride);
  }

  function currentTarget() {
    return chooseFitTarget(currentHrMax(), fitObservations);
  }

  function currentFit(): FitReadout {
    const target = currentTarget();
    const label = target.source === "personal" ? "あなた" : "標準";
    return {
      connected: heartStatus === "connected",
      score: liveScore,
      bpm: smoothedBpm,
      targetText:
        heartStatus === "connected"
          ? `目標 ${Math.round(target.targetBpm)}（${label}）`
          : heartStatus === "disconnected"
            ? "切断されました。再接続できます"
            : "心拍未接続",
    };
  }

  function heartHomeState() {
    const target = currentTarget();
    const label = target.source === "personal" ? "あなたのデータ" : "標準（最大心拍の60%）";
    return {
      supported: heartStatus !== "unsupported",
      connected: heartStatus === "connected",
      status: heartDetail,
      age: heartSettings.age,
      hrMaxOverride: heartSettings.hrMaxOverride,
      cuesEnabled: heartSettings.cuesEnabled,
      targetText: `いまの目標: ${Math.round(target.targetBpm)} bpm（${label}）`,
      target: describeFitTarget(target),
    };
  }

  function noteHeartSample(bpm: number, atMs: number): void {
    heartSamples.push({ atMs, bpm });
    const cutoff = atMs - 15_000;
    if (heartSamples.length > 40) {
      heartSamples = heartSamples.filter((sample) => sample.atMs >= cutoff);
    }
    smoothedBpm = smoothHeartRate(heartSamples, atMs);
    const target = currentTarget();
    liveScore = smoothedBpm == null ? null : fitScore(smoothedBpm, target.targetBpm, currentHrMax());
    if (session?.status === "active") {
      const offsetMs = Math.max(0, atMs - sessionStartedMs);
      const last = sessionTrace[sessionTrace.length - 1];
      if (!last || offsetMs - last.offsetMs >= 1000) {
        sessionTrace.push({ offsetMs, bpm: smoothedBpm ?? bpm });
      }
    }
    if (ui.getCurrent() === "session" && paintFit(ui.mounts.session, currentFit())) return;
    if (ui.getCurrent() === "session") refreshSession();
  }

  function applyHeartStatus(status: HeartLinkStatus, detail?: string): void {
    heartStatus = status;
    if (detail) heartDetail = detail;
    if (status !== "connected") {
      smoothedBpm = null;
      liveScore = null;
    }
    refreshHome();
    if (ui.getCurrent() === "session") refreshSession();
  }

  async function connectSensor(): Promise<void> {
    if (!heartRateSupported()) {
      applyHeartStatus("unsupported", BLUETOOTH_UNAVAILABLE_MESSAGE);
      return;
    }
    heartLink?.disconnect();
    heartLink = await connectHeartRate({
      onSample: noteHeartSample,
      onStatus: applyHeartStatus,
    });
  }

  function disconnectSensor(): void {
    heartLink?.disconnect();
    heartLink = null;
    applyHeartStatus("disconnected", "切断しました。心拍なしでも学習できます。");
  }

  function rememberObservation(answer: QuestionAnswer): void {
    if (
      answer.heartRateBpm == null ||
      answer.correct == null ||
      answer.responseTimeMs == null
    ) {
      return;
    }
    fitObservations.push({
      bpm: answer.heartRateBpm,
      correct: answer.correct,
      responseTimeMs: answer.responseTimeMs,
    });
  }

  function heartResult(
    ended: LearningSession | null,
    saved: QuestionAnswer[],
  ): HeartResultSummary | null {
    if (!ended) return null;
    const scored = saved.filter((answer) => typeof answer.fitScore === "number");
    const withHr = saved.filter(
      (answer) => typeof answer.heartRateBpm === "number" && typeof answer.correct === "boolean",
    );
    const samples = ended.heartSamples ?? [];
    if (scored.length === 0 && withHr.length === 0 && samples.length < 2) return null;
    const averageScore =
      scored.length === 0
        ? null
        : Math.round(scored.reduce((sum, answer) => sum + (answer.fitScore ?? 0), 0) / scored.length);
    const hrMax = currentHrMax();
    const zones = timeInZones(
      samples.map((sample) => ({ atMs: sample.offsetMs, bpm: sample.bpm })),
      hrMax,
    );
    const zoneRows = (Object.keys(ZONE_LABEL) as HrZone[]).map((id) => ({
      label: ZONE_LABEL[id],
      seconds: zones[id] / 1000,
    }));
    const bands = accuracyByBand(
      withHr.map((answer) => ({
        bpm: answer.heartRateBpm ?? 0,
        correct: answer.correct === true,
      })),
    ).map((band) => ({
      label: `${band.fromBpm}–${band.fromBpm + 9} bpm`,
      count: band.count,
      accuracyPercent: Math.round(band.accuracy * 100),
    }));
    const source = ended.fitTargetSource === "personal" ? "あなた" : "標準";
    const targetText =
      ended.fitTargetBpm == null
        ? "目標: 記録なし"
        : `目標 ${Math.round(ended.fitTargetBpm)} bpm（${source}）`;
    return { averageScore, targetText, zones: zoneRows, bands };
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
    session = withDistance(session);
    await sessions.save(session);
  }

  async function startSession(mode: "normal" | "review" = "normal"): Promise<void> {
    if (!content) return;
    if (transitioning) return;
    reviewPlaylist = null;
    if (mode === "review") {
      const items = weakQuestions(loadPracticeLog(practiceStorage()), content);
      if (items.length === 0) {
        homeError = "復習する問題はありません。";
        refreshHome();
        return;
      }
      // Review audio can come from any pack, so make sure each file is on the phone.
      const cached = await audioCache.ensureCached(items.map((item) => item.audioUrl));
      if (!cached.ok) {
        homeError =
          "復習する問題の音声を用意できませんでした。オンラインで「音声を用意する」を押してからもう一度試してください。";
        refreshHome();
        return;
      }
      reviewPlaylist = { ...content, items };
    } else {
      await updateCacheStatus();
      if (!cacheReady) {
        homeError = "先に「音声を用意する」を完了してください。";
        refreshHome();
        return;
      }
    }

    interruptListening();
    micDenied = false;
    voiceSupported = recognizer.isSupported();
    await reloadProgress();
    const cursor =
      reviewPlaylist != null
        ? sortedQuestions(reviewPlaylist)[0]!.id
        : resolvePlaylistStart(playlist()!, progress);
    const ready = createReadySession(newId(), content.id, new Date().toISOString(), cursor);
    session = activateSession(ready);
    tracker.stop();
    sessionGps = gpsEnabled;
    if (sessionGps) tracker.start();
    currentQuestion = questionById(content, cursor);
    questionShownAt = Date.now();
    sessionStartedMs = questionShownAt;
    sessionTrace = [];
    sessionMessage = voiceSupported
      ? "再生を押すと問題が流れます。終わったら、エー／ビー／シーで答えてください。"
      : "再生を押すと問題が流れます。このブラウザでは画面のボタンで解答してください。";
    if (reviewPlaylist) {
      sessionMessage = `間違えた問題の復習です（${reviewPlaylist.items.length}問）。${sessionMessage}`;
    }
    void wake.setActive(wakeEnabled);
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
    const nextCursor = nextAfter(playlist()!, currentQuestion.id);
    session = recordHeardQuestion(session, currentQuestion.id, nextCursor);
    await persistSession();
  }

  async function advanceToNext(autoplay: boolean): Promise<void> {
    if (!content || !currentQuestion || !session) return;
    player.pause();
    await markHeardCurrent();
    const nextId = nextAfter(playlist()!, currentQuestion.id);
    currentQuestion = questionById(content, nextId);
    questionShownAt = Date.now();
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
    const answeredAtMs = Date.now();
    const bpm = smoothedBpm == null ? null : Math.round(smoothedBpm);
    const target = currentTarget();
    const score = bpm == null ? null : fitScore(bpm, target.targetBpm, currentHrMax());
    const correct = gradeAnswer(choice, currentQuestion.correctChoice);
    const answer: QuestionAnswer = {
      id: newId(),
      sessionId: session.id,
      questionId: currentQuestion.id,
      choice,
      inputMethod: method,
      answeredAt: new Date(answeredAtMs).toISOString(),
      heartRateBpm: bpm,
      fitScore: score,
      correct,
      responseTimeMs: Math.max(0, answeredAtMs - questionShownAt),
    };
    try {
      await answersRepo.save(answer);
      recordPracticeAnswer(answer, currentQuestion.transcript, currentQuestion.correctChoice);
    } catch (err) {
      sessionMessage = err instanceof Error ? err.message : "解答の保存に失敗しました";
      refreshSession();
      return;
    }
    rememberObservation(answer);
    if (correct != null) {
      try {
        await gradeCue.play(correct);
      } catch {
        // The tone is a hint. A failed cue still keeps the saved answer.
      }
    }
    if (heartSettings.cuesEnabled && score != null && bpm != null) {
      try {
        await speakJapanese(fitCuePhrase(score, bpm, target.targetBpm));
      } catch {
        // A stuck voice must not block the next question.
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
    if (session?.status === "active") void wake.setActive(wakeEnabled);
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
    void wake.setActive(false);
    sessionMessage = "一時停止しました。再生でもう一度聞くか、A / B / C を押してください。";
    refreshSession();
  }

  /** Earphone "previous": start the current question again from the top. */
  async function onReplay(): Promise<void> {
    if (transitioning || !session || session.status !== "active") return;
    interruptListening();
    player.pause();
    player.rewind();
    await onPlay();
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
      const target = currentTarget();
      tracker.stop();
      void wake.setActive(false);
      const ended = endSession(
        {
          ...withDistance(session),
          heartSamples: sessionTrace,
          fitTargetBpm: target.targetBpm,
          fitTargetSource: target.source,
        },
        new Date().toISOString(),
      );
      session = ended;
      await sessions.save(ended);

      // A review replays questions already heard, so it leaves the saved place alone.
      if (!reviewPlaylist) {
        const updated = mergeHeardIntoProgress(
          progress,
          content.id,
          ended.heardQuestionIds,
          sortedQuestions(playlist()!),
          new Date().toISOString(),
        );
        await progressRepo.save(updated);
        progress = updated;
      }
      reviewPlaylist = null;
      await updateCacheStatus();

      const saved = await answersRepo.listBySession(ended.id);
      const fitScores = saved
        .map((answer) => answer.fitScore)
        .filter((value): value is number => typeof value === "number");
      const sessionFit =
        fitScores.length === 0
          ? null
          : Math.round(fitScores.reduce((sum, value) => sum + value, 0) / fitScores.length);
      stampSessionFitScore(ended.id, sessionFit, practiceStorage());
      stampSessionDistance(ended.id, ended.distanceMeters, practiceStorage());
      sessionGps = false;
      lastRawAnswers = saved;
      lastAnswers = answerRows(saved);
      lastReview = reviewRows(ended.heardQuestionIds, saved);
      lastEndedSession = ended;
      session = null;
      currentQuestion = null;
      listening = false;
      media.deactivate();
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

  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) {
      wake.dispose();
      media.deactivate();
    }
  });

  window.addEventListener("hashchange", () => {
    if (ui.getCurrent() !== "session") {
      interruptListening();
      player.pause();
      media.setPlaying(false);
    }
  });

  try {
    content = await loadLearningContent();
    await reloadProgress();
    const history = await answersRepo.listAll();
    fitObservations = history.flatMap((answer) =>
      answer.heartRateBpm == null ||
      answer.correct == null ||
      answer.responseTimeMs == null ||
      !answeredSinceReset(answer.answeredAt, heartSettings.targetResetAt)
        ? []
        : [
            {
              bpm: answer.heartRateBpm,
              correct: answer.correct,
              responseTimeMs: answer.responseTimeMs,
            },
          ],
    );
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
