# Tasks: 走りながらTOEICリスニング学習

**Input**: Design documents from `/specs/001-run-toeic-listening/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: plan.md / research.md / constitution により Vitest 単体・契約テストを必須とする（E2E フレームワークは初版対象外。UI/SW は quickstart 手動検証）。

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- 単一フロントエンド PWA: `src/`, `public/`, `content/`, `tests/`（plan.md 準拠）

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Vite + TypeScript + Vitest のプロジェクト初期化とディレクトリ骨格

- [X] T001 Create repository root layout per plan.md (`public/`, `public/icons/`, `public/audio/part2/`, `src/app/views/`, `src/domain/`, `src/storage/`, `src/audio/`, `src/geo/`, `src/content/`, `content/`, `tests/unit/`, `tests/contract/`)
- [X] T002 Initialize Vite + TypeScript project with `package.json`, `tsconfig.json`, `vite.config.ts`, and root `index.html` linking entry `src/main.ts`
- [X] T003 [P] Configure Vitest in `vite.config.ts` / `vitest.config.ts` and add `npm test` / `npm run dev` / `npm run build` scripts in `package.json`
- [X] T004 [P] Add base styles and large-tap-target CSS variables in `src/styles.css` (imported from `src/main.ts`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 全ユーザーストーリー共通の型・コンテンツ読込・永続化・PWA 骨格・画面切替。完了するまで US 実装を開始しない

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T005 Define shared domain types for `LearningContent`, `Question`, `LearnerProgress`, `LearningSession`, `ProgressSummary`, and `DistanceStatus` in `src/domain/types.ts`, citing constrained fields from data-model.md: `LearningContent.id`, `LearningContent.title`, `LearningContent.part`, `LearningContent.items`, `Question.id`, `Question.order`, `Question.audioUrl`, `Question.transcript`, `Question.promptLabel`, `LearnerProgress.contentId`, `LearnerProgress.nextQuestionId`, `LearnerProgress.completedQuestionIds`, `LearnerProgress.updatedAt`, `LearningSession.id`, `LearningSession.contentId`, `LearningSession.startedAt`, `LearningSession.endedAt`, `LearningSession.status`, `LearningSession.heardQuestionIds`, `LearningSession.listenedCount`, `LearningSession.distanceMeters`, `LearningSession.distanceStatus`, `LearningSession.cursorQuestionId`, `ProgressSummary.totalDistanceMeters`, `ProgressSummary.totalListenedCount`, `ProgressSummary.uniqueCompletedCount`, `ProgressSummary.totalQuestionCount`, `ProgressSummary.completionRatio`, `ProgressSummary.hasAnySession`
- [X] T006 [P] Create Part 2 sample content manifest conforming to `contracts/content-manifest.schema.json` in `content/part2-sample.json` (or `public/content/part2-sample.json`), enforcing data-model.md `LearningContent.items` (min length 1), `LearningContent.part` (`"part2"`), `Question.audioUrl` (non-empty), and `Question.transcript` (non-empty)
- [X] T007 [P] Add placeholder Part 2 audio assets referenced by the manifest under `public/audio/part2/`
- [X] T008 Implement content loader that fetches/parses the manifest in `src/content/load.ts` per `contracts/content-manifest.schema.json`
- [X] T009 Implement IndexedDB open/schema (`2jolab-run` v1, stores `sessions` / `progress`) and repository ports in `src/storage/idb.ts` per `contracts/storage-api.md` and data-model.md IndexedDB schema
- [X] T010 [P] Implement in-memory `SessionRepository` / `ProgressRepository` fakes for contract tests in `tests/contract/storage.memory.test.ts` covering `contracts/storage-api.md` invariants for `LearningSession.listenedCount`, `LearnerProgress.completedQuestionIds`, and `LearnerProgress.nextQuestionId`
- [X] T011 [P] Create Web App Manifest in `public/manifest.webmanifest` and icons in `public/icons/` per `contracts/pwa-manifest.md`; link from `index.html`
- [X] T012 Implement Service Worker shell registration entry in `src/main.ts` and worker module in `src/sw.ts` (or `public/sw.js`) for `app-shell-v1` per `contracts/pwa-manifest.md`
- [X] T013 Implement view switcher (hash or view-state, no router library) in `src/app/ui.ts` with mount points for home / session / result / progress
- [X] T014 Create empty view shells in `src/app/views/home.ts`, `src/app/views/session.ts`, `src/app/views/result.ts`, and `src/app/views/progress.ts` wired from `src/app/ui.ts`

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - ランニング中にリスニング学習を行う (Priority: P1) 🎯 MVP

**Goal**: セッション開始前に音声を端末へ用意し、再生／一時停止／次へ／終了で聞き流し学習でき、聞いた問題数と続き位置を端末に残して再開できる

**Independent Test**: 学習セッションを開始し、音声を再生・一時停止・終了できることと、終了後に学習した問題数が残り、再開始で続きから再開できること（位置情報は不要）

### Tests for User Story 1

> **NOTE: Write these tests FIRST, ensure they FAIL before implementation**

- [X] T015 [P] [US1] Unit tests for session state transitions (`ready` → `active` → `ended`) and cursor restore in `tests/unit/session.test.ts` for data-model.md `LearningSession.status`, `LearningSession.cursorQuestionId`, `LearningSession.endedAt`
- [X] T016 [P] [US1] Unit tests for progress update rules (re-listen does not duplicate; next cursor) in `tests/unit/progress.test.ts` for data-model.md `LearnerProgress.completedQuestionIds`, `LearnerProgress.nextQuestionId`
- [X] T017 [P] [US1] Contract/unit tests for audio cache gate (`ensureCached` / `isCached` / empty URL list) with Cache Storage mock in `tests/unit/audio-cache.test.ts` per `contracts/audio-cache-api.md`

### Implementation for User Story 1

- [X] T018 [P] [US1] Implement pure session helpers (create ready session, activate, record heard question, end session) in `src/domain/session.ts` using data-model.md `LearningSession.status`, `LearningSession.heardQuestionIds`, `LearningSession.listenedCount` (>= 0), `LearningSession.cursorQuestionId`, `LearningSession.endedAt`
- [X] T019 [P] [US1] Implement pure progress helpers (merge heard IDs, compute next question, completion ratio inputs) in `src/domain/progress.ts` using data-model.md `LearnerProgress.completedQuestionIds`, `LearnerProgress.nextQuestionId`, `LearnerProgress.updatedAt`
- [X] T020 [US1] Implement `AudioCache` (`ensureCached`, `isCached`, `cachedCount`) in `src/audio/cache.ts` targeting Cache Storage name `audio-v1` per `contracts/audio-cache-api.md` and data-model.md Cache Storage section
- [X] T021 [US1] Extend Service Worker in `src/sw.ts` (or `public/sw.js`) for Cache First audio responses coordinated with `src/audio/cache.ts`
- [X] T022 [US1] Implement `HTMLAudioElement` player wrapper (play / pause / load next URL) in `src/audio/player.ts`
- [X] T023 [US1] Persist/load sessions and progress via `src/storage/idb.ts` on start/end/interrupt, enforcing `contracts/storage-api.md` invariants for `LearningSession.listenedCount` and `LearnerProgress.completedQuestionIds`
- [X] T024 [US1] Implement home view start gate (cache prep UI, block start until ready, resume cursor) in `src/app/views/home.ts` using `src/content/load.ts`, `src/audio/cache.ts`, and data-model.md `LearnerProgress.nextQuestionId`
- [X] T025 [US1] Implement session view with large controls (play / pause / next / end) in `src/app/views/session.ts` wired to `src/audio/player.ts` and `src/domain/session.ts`
- [X] T026 [US1] Implement minimal result view showing session `listenedCount` (distance placeholder OK) in `src/app/views/result.ts` for data-model.md `LearningSession.listenedCount`
- [X] T027 [US1] Wire US1 flow in `src/main.ts` / `src/app/ui.ts` (home → cache → session → result → resume)

**Checkpoint**: User Story 1 is fully functional and testable independently (audio learning + resume without GPS)

---

## Phase 3b: 制約語彙の A/B/C 解答（US1 拡張 / User Story 1a）

**Goal**: 問題音声の終了後に Web Speech で A/B/C を受け、失敗時とマイク拒否時は大きなボタンとスキップで進める。解答は IndexedDB に残り、結果画面に出る。US2 GPS / US3 進捗可視化 / US4 英文復習は実装しない。

**Independent Test**: `npm test` の写像・再試行・注入認識器テストと、quickstart V9。

- [X] T044 [P] [US1] Unit tests for transcript→choice mapping, including empty string, 「こんにちは」, "see", and "be", in `tests/unit/map-choice.test.ts`
- [X] T045 [P] [US1] Unit tests for confidence, retry, and button fallback in `tests/unit/voice-decide.test.ts` and `tests/unit/collect-voice.test.ts` using an injected recognizer
- [X] T046 [P] [US1] Unit tests for the Web Speech adapter (alternatives, mic denial, abort, no grammar) in `tests/unit/web-speech-recognizer.test.ts`
- [X] T047 [US1] Implement `mapTranscriptToChoice` in `src/speech/map-choice.ts` and retry decisions in `src/speech/decide.ts`
- [X] T048 [US1] Implement injectable `collectVoiceChoice` and `createWebSpeechRecognizer` in `src/speech/collect.ts` and `src/speech/recognizer.ts`, plus a listen cue in `src/speech/cue.ts`
- [X] T049 [US1] Bump IndexedDB to v2 with an `answers` store and `AnswerRepository` in `src/storage/idb.ts` per `contracts/storage-api.md` (`QuestionAnswer.choice`, `QuestionAnswer.inputMethod`, `QuestionAnswer.answeredAt`)
- [X] T050 [US1] Session UI: large A/B/C, skip, listening cue, Google disclosure in `src/app/views/session.ts`. Advance only on a valid answer or skip from `src/main.ts`. Show saved answers on `src/app/views/result.ts`
- [X] T051 [US1] Bump the app-shell cache to `app-shell-v3` in `public/sw.js` (audio cache stays `audio-v2`) and drop retired cache names on activate
- [X] T052 [P] [US1] Document the behavior in `specs/001-run-toeic-listening/spec.md`, `plan.md`, `data-model.md`, `tasks.md`, `research.md`, `quickstart.md`, and `contracts/speech-answer-api.md`

**Checkpoint**: Voice or buttons can answer a Part 2 item. Skipping is explicit. Mic denial still completes a session.

---

## Phase 4: User Story 2 - 走った距離を記録する (Priority: P2)

**Goal**: 位置情報許可時にセッション走行距離を自動計測し結果に問題数と併記。拒否時は未計測のまま音声学習を妨げない

**Independent Test**: 位置許可端末でセッション後に距離が記録されること。拒否しても音声学習と問題数記録が成立すること

### Tests for User Story 2

- [ ] T028 [P] [US2] Unit tests for `haversineMeters` / `accumulateDistance` (known pairs, accuracy filter, empty/single point → unavailable, partial) in `tests/unit/distance.test.ts` per `contracts/geolocation-distance-api.md`

### Implementation for User Story 2

- [ ] T029 [P] [US2] Implement pure distance functions in `src/domain/distance.ts` per `contracts/geolocation-distance-api.md`
- [ ] T030 [US2] Implement `DistanceTracker` (`start` / `stop` / `getResult`) wrapping `watchPosition` in `src/geo/tracker.ts` per `contracts/geolocation-distance-api.md`; on denial set data-model.md `LearningSession.distanceMeters` to `null` and `LearningSession.distanceStatus` to `"unavailable"`
- [ ] T031 [US2] Integrate tracker lifecycle into session start/end in `src/app/views/session.ts` and persist `distanceMeters` / `distanceStatus` via `src/storage/idb.ts` for data-model.md `LearningSession.distanceMeters` and `LearningSession.distanceStatus` (`"measured" | "partial" | "unavailable"`)
- [ ] T032 [US2] Show session distance alongside listened count on result view in `src/app/views/result.ts` (FR-008); keep learning usable when status is unavailable (FR-007)

**Checkpoint**: User Stories 1 AND 2 both work independently (GPS optional)

---

## Phase 5: User Story 3 - 学習の続き具合を見える化する (Priority: P3)

**Goal**: 過去セッションから累計距離・累計問題数・コンテンツ進み具合を進捗画面で把握し、実績ゼロ時は開始へ誘導する

**Independent Test**: 複数セッション記録がある状態で進捗画面を開き、累計値と続き具合が分かること。実績ゼロ時は誘導が表示されること

### Tests for User Story 3

- [ ] T033 [P] [US3] Unit tests for `ProgressSummary` derivation (sum distances ignoring null, sum listenedCount, completionRatio, hasAnySession) in `tests/unit/progress-summary.test.ts` for data-model.md `ProgressSummary.totalDistanceMeters`, `ProgressSummary.totalListenedCount`, `ProgressSummary.uniqueCompletedCount`, `ProgressSummary.totalQuestionCount`, `ProgressSummary.completionRatio`, `ProgressSummary.hasAnySession`

### Implementation for User Story 3

- [ ] T034 [US3] Extend `src/domain/progress.ts` with `buildProgressSummary(sessions, learnerProgress, content)` implementing data-model.md ProgressSummary aggregation rules
- [ ] T035 [US3] Implement progress view listing totals, completion ratio, and empty-state CTA in `src/app/views/progress.ts` using `src/storage/idb.ts` `listByContent` / `get`
- [ ] T036 [US3] Add navigation to/from progress in `src/app/ui.ts` and home entry points in `src/app/views/home.ts`

**Checkpoint**: Progress visualization works with stored sessions only (no new GPS dependency)

---

## Phase 6: User Story 4 - セッション後に英文テキストを確認する (Priority: P3)

**Goal**: セッション終了後に聞いた問題の英文テキストを結果／復習として表示。0 問のときは空状態と再開誘導。正答・解説は出さない

**Independent Test**: 1 問以上聞いたセッション終了後に英文テキストが表示されること。0 問終了時は空状態と再開誘導があること

### Implementation for User Story 4

- [ ] T037 [P] [US4] Add helper to resolve heard question transcripts from content items in `src/domain/progress.ts` or `src/content/transcripts.ts` using data-model.md `Question.transcript` and `LearningSession.heardQuestionIds`
- [ ] T038 [US4] Extend result/review UI in `src/app/views/result.ts` to list transcripts for heard questions; show empty state + resume CTA when none (FR-014 / SC-008); do not add answer/explanation fields

**Checkpoint**: All user stories independently functional

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: 品質・検証・ドキュメント横断

- [ ] T039 [P] Verify sample `content/part2-sample.json` (or public path) against `contracts/content-manifest.schema.json` and fix mismatches
- [ ] T040 [P] Tune session UI tap targets / offline messaging in `src/app/views/session.ts` and `src/app/views/home.ts` for FR-003 / FR-013
- [ ] T041 Run full Vitest suite (`npm test`) and fix failures across `tests/unit/` and `tests/contract/`
- [ ] T042 Execute manual scenarios V1–V8 in `specs/001-run-toeic-listening/quickstart.md` on localhost/HTTPS mobile browser and record gaps as follow-ups only if blocking
- [X] T043 [P] Ensure `README.md` (repo root) documents `npm install` / `npm run dev` / `npm test` and PWA/offline constraints aligned with quickstart.md

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3+)**: All depend on Foundational phase completion
  - Prefer P1 → P2 → P3 order for incremental delivery
  - US3/US4 can proceed after US1 persistence exists; US2 only needs US1 session lifecycle hooks
- **Polish (Final Phase)**: Depends on desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: After Foundational - no dependency on other stories — **MVP**
- **User Story 1a (voice A/B/C)**: After US1 session/result shells. Does not require US2, US3, or US4
- **User Story 2 (P2)**: After Foundational; integrates into US1 session/result but independently testable with GPS denied
- **User Story 3 (P3)**: After Foundational; needs persisted sessions/progress (from US1, optionally US2 distances)
- **User Story 4 (P3)**: After Foundational; extends US1 result view with `Question.transcript`; independently testable without GPS/progress screen

### Within Each User Story

- Tests (if included) MUST be written and FAIL before implementation
- Domain pure functions before I/O boundaries
- Boundaries before views
- Story complete before moving to next priority when staffing is serial

### Parallel Opportunities

- Phase 1: T003 / T004 in parallel after T002
- Phase 2: T006 / T007 / T010 / T011 in parallel; T005 before loaders that import types
- Phase 3: T015 / T016 / T017 in parallel; T018 / T019 in parallel; then cache → player → views
- Phase 4: T028 then T029 parallel-safe with unrelated files; T030–T032 sequential on session/result
- Phase 5: T033 parallel with other stories’ tests; T034 → T035 → T036
- Phase 6: T037 parallelizable; T038 depends on result view
- After Foundational, US2 domain work can overlap US1 view polish if files do not conflict

---

## Parallel Example: User Story 1

```bash
# Launch US1 tests together:
Task: "Unit tests for session state transitions in tests/unit/session.test.ts"
Task: "Unit tests for progress update rules in tests/unit/progress.test.ts"
Task: "Contract/unit tests for audio cache gate in tests/unit/audio-cache.test.ts"

# Launch US1 domain helpers together:
Task: "Implement pure session helpers in src/domain/session.ts"
Task: "Implement pure progress helpers in src/domain/progress.ts"
```

## Parallel Example: User Story 2

```bash
Task: "Unit tests for haversine/accumulateDistance in tests/unit/distance.test.ts"
Task: "Implement pure distance functions in src/domain/distance.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Independent Test for US1 + quickstart V2–V4
5. Demo installable PWA listening session offline

### Incremental Delivery

1. Setup + Foundational → foundation ready
2. US1 → MVP listening + resume
3. US2 → GPS distance on results
4. US3 → progress summary
5. US4 → post-session transcripts
6. Polish → quickstart V1–V8

### Parallel Team Strategy

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Dev A: User Story 1 (critical path)
   - Dev B: User Story 2 domain + tracker (merge into session after US1 hooks exist)
   - Dev C: User Story 3 summary + User Story 4 transcripts (after US1 persistence/result shell)
3. Integrate at session/result/progress boundaries only

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- [Story] label maps task to specific user story for traceability
- Constrained field rules live in data-model.md; tasks cite `Entity.field` instead of duplicating validation prose
- No answer/explanation fields in Question (data-model.md / FR-014)
- Avoid Workbox, idb wrappers, UI frameworks, and router libraries (research.md / constitution I)
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
