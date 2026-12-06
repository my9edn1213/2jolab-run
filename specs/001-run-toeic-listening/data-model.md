# Data Model: 走りながらTOEICリスニング学習

**Feature**: `001-run-toeic-listening`  
**Date**: 2026-11-29

## 概要

初版はサーバー側永続化なし。学習履歴・続き位置は端末の IndexedDB、教材メタデータは静的 JSON、音声バイナリは Cache Storage（Service Worker）に保持する。

---

## Entities

### 1. LearningContent（学習コンテンツ）

静的マニフェスト上の教材セット。初版は Part 2 サンプル 1 セット。

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | コンテンツセット ID（例: `part2-sample-v1`） |
| `title` | string | 表示名 |
| `part` | `"part2"` | TOEIC パート（初版固定） |
| `items` | Question[] | 問題一覧（順序付き） |

**Validation**:
- `items.length >= 1`
- `id` は非空・アプリ内一意

---

### 2. Question（問題）

Part 2 形式の 1 問。音声と復習用英文テキストを持つ。

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | 問題 ID（コンテンツ内一意） |
| `order` | number | 再生順（0 始まりまたは 1 始まり。実装で統一） |
| `audioUrl` | string | 音声アセットの相対／絶対 URL |
| `transcript` | string | セッション後表示用の英文（問題文） |
| `promptLabel` | string \| optional | UI 用短いラベル（例: Q1） |
| `choices` | `{ A, B, C: string }` | 音声で読む三つの応答。それぞれ非空 |
| `correctChoice` | `"A" \| "B" \| "C"` | その問題の正解。応答のうち正当なものは一つ |

**Validation**:
- `audioUrl` 非空
- `transcript` 非空（FR-014）
- `choices.A/B/C` は非空文字列
- `correctChoice` は A、B、C のいずれか。解説文は持たない

**Notes**:
- 走行中の進行は、制約語彙の音声解答・画面の A/B/C・明示的なスキップのいずれか。正誤は `correctChoice` と採用した解答の比較で、結果画面と短い効果音に使う。保存済み解答に正誤フィールドは持たず、表示時に教材から引く。
- `transcript` は結果画面の英文復習に出す。

---

### 3. LearnerProgress（学習者進捗／続き位置）

端末上の「いまどこまで進んだか」。ログインなしの単一学習者を前提。

| Field | Type | Description |
|-------|------|-------------|
| `contentId` | string | 対象コンテンツ ID |
| `nextQuestionId` | string \| null | 次回セッション開始時の問題。全問消化済みなら `null` |
| `completedQuestionIds` | string[] | 少なくとも 1 回「聞いた」とみなした問題 ID（重複なし） |
| `updatedAt` | string (ISO 8601) | 最終更新日時 |

**Validation**:
- `completedQuestionIds` の要素は当該コンテンツの `Question.id` に存在する
- 同一問題の再聴は `completedQuestionIds` を増やさない（Edge Case: 聞いた回数と新規進捗の混同防止）

**Derived（表示用・永続化必須ではない）**:
- `completionRatio = completedQuestionIds.length / items.length`
- 累計問題数の「ユニーク進捗」はこの集合の大きさ

---

### 4. LearningSession（学習セッション）

一度の走行／学習のまとまり。

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | セッション ID（UUID 等） |
| `contentId` | string | 使用コンテンツ |
| `startedAt` | string (ISO 8601) | 開始時刻 |
| `endedAt` | string (ISO 8601) \| null | 終了時刻。進行中は `null` |
| `status` | `"ready" \| "active" \| "ended"` | 状態 |
| `heardQuestionIds` | string[] | このセッションで聞いた問題 ID（順序保持。同一問の再聴は仕様に応じ 1 回または回数記録。進捗ユニークとは分離） |
| `listenedCount` | number | セッションで「聞いた問題数」（結果表示用。通常は `heardQuestionIds` のユニーク数） |
| `distanceMeters` | number \| null | 走行距離（メートル）。未計測は `null` |
| `distanceStatus` | `"measured" \| "partial" \| "unavailable"` | 計測状態 |
| `cursorQuestionId` | string \| null | 中断時の続き位置 |

**Validation**:
- `endedAt` があるとき `status === "ended"`
- `listenedCount >= 0`
- `distanceMeters === null` のとき `distanceStatus` は `"unavailable"`（または部分計測方針に合わせ `"partial"` とメートル併記）

---

### 5. ProgressSummary（進捗サマリ）

永続エンティティではなく、セッション群 + LearnerProgress からの導出。

| Field | Type | Description |
|-------|------|-------------|
| `totalDistanceMeters` | number | 累計走行距離（`null` セッションは加算しない） |
| `totalListenedCount` | number | 累計学習問題数（セッションの `listenedCount` 合計、またはユニーク方針を実装で固定） |
| `uniqueCompletedCount` | number | `completedQuestionIds.length` |
| `totalQuestionCount` | number | コンテンツ問題数 |
| `completionRatio` | number | 0〜1 |
| `hasAnySession` | boolean | 誘導 UI 用 |

**Assumption（初版の集計ルール）**:
- 累計走行距離: 各セッションの `distanceMeters` が number のものの合計
- 累計学習問題数（結果・進捗の「学んだ問題数」）: 各セッションの `listenedCount` の合計（同一問題の別セッション再聴も加算してよい。ユニーク進み具合は `completionRatio` で別表示）

---

### 6. QuestionAnswer（解答）

採用された 1 回の A/B/C。スキップは保存しない。同一セッションで同じ問題に複数回答えた場合は行を追加する（上書きしない）。

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | 解答 ID |
| `sessionId` | string | 親セッション ID |
| `questionId` | string | 問題 ID |
| `choice` | `"A" \| "B" \| "C"` | 選択 |
| `inputMethod` | `"voice" \| "button"` | 音声認識か画面ボタンか |
| `answeredAt` | string (ISO 8601) | 採用時刻 |

**Validation**:
- `choice` は A/B/C のみ
- `inputMethod` は `voice` または `button`
- `id` / `sessionId` / `questionId` / `answeredAt` は非空
- 語彙外の発話や低信頼の発話からは行を作らない

---

## Relationships

```text
LearningContent 1──* Question
LearningContent 1──1 LearnerProgress   (端末あたり・コンテンツあたり)
LearningContent 1──* LearningSession
LearningSession *──* Question          (heardQuestionIds 経由)
LearningSession 1──* QuestionAnswer
ProgressSummary ← derived from LearningSession[] + LearnerProgress + LearningContent
```

---

## State Transitions: LearningSession

```text
[準備] ready
   │ 音声キャッシュ完了 & 開始操作
   ▼
[走行中] active
   │ 終了操作 / タブ復帰後の明示終了
   ▼
[終了] ended  → LearnerProgress 更新、結果画面へ
```

- `ready → active`: 必須音声が Cache Storage に揃っていること（FR-013）
- `active` 中: 再生／一時停止。問題音声の終了後に音声聞き取り。有効な A/B/C（音声またはボタン）またはスキップでのみ次の問題へ進む。GPS 点の収集は US2
- タブ閉鎖: `cursorQuestionId` と途中セッションを IDB に書き、再開時に復元（Edge Case）。非表示の間はマイクを止める
- `active → ended`: `listenedCount` / `distanceMeters` を確定し永続化。保存済み `QuestionAnswer` を結果画面へ出す

---

## IndexedDB 論理スキーマ

**Database name**: `2jolab-run`  
**Version**: 2（v1 の `sessions` / `progress` は維持し、`answers` を追加する）

| Object Store | Key Path | Indexes | Contents |
|--------------|----------|---------|----------|
| `sessions` | `id` | `by-startedAt`, `by-contentId` | LearningSession |
| `progress` | `contentId` | — | LearnerProgress |
| `answers` | `id` | `by-sessionId`, `by-answeredAt` | QuestionAnswer |

教材 JSON・音声ファイルは IDB に入れない（静的配信 + Cache Storage）。

---

## Cache Storage

| Cache Name | Contents |
|------------|----------|
| `audio-v3` | マニフェスト上の `audioUrl` に対応する Response。応答の言い回しを直したため v2 から更新 |
| `app-shell-v6` | HTML/JS/CSS/マニフェスト等のアプリシェル。正誤の効果音と結果の採点表示に合わせて v5 から更新 |

セッション開始ゲート: 当該セッションで使う `audioUrl` がすべて `audio-v3` に存在すること。Service Worker の activate では、上記 2 つ以外のキャッシュ名を削除する。
