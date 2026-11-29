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
| `transcript` | string | セッション後表示用の英文テキスト |
| `promptLabel` | string \| optional | UI 用短いラベル（例: Q1） |

**Validation**:
- `audioUrl` 非空
- `transcript` 非空（FR-014）
- 正答・解説フィールドは初版に持たない

**Notes**:
- 走行中は解答入力なし（聞き流し）。`transcript` は結果画面でのみ使用。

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

## Relationships

```text
LearningContent 1──* Question
LearningContent 1──1 LearnerProgress   (端末あたり・コンテンツあたり)
LearningContent 1──* LearningSession
LearningSession *──* Question          (heardQuestionIds 経由)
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
- `active` 中: 再生／一時停止／次へ。GPS 点を収集
- タブ閉鎖: `cursorQuestionId` と途中セッションを IDB に書き、再開時に復元（Edge Case）
- `active → ended`: `listenedCount` / `distanceMeters` を確定し永続化

---

## IndexedDB 論理スキーマ

**Database name**: `2jolab-run`  
**Version**: 1

| Object Store | Key Path | Indexes | Contents |
|--------------|----------|---------|----------|
| `sessions` | `id` | `by-startedAt`, `by-contentId` | LearningSession |
| `progress` | `contentId` | — | LearnerProgress |

教材 JSON・音声ファイルは IDB に入れない（静的配信 + Cache Storage）。

---

## Cache Storage

| Cache Name | Contents |
|------------|----------|
| `audio-v1` | マニフェスト上の `audioUrl` に対応する Response |
| `app-shell-v1` | HTML/JS/CSS/マニフェスト等のアプリシェル（インストール・再訪用） |

セッション開始ゲート: 当該セッションで使う `audioUrl` がすべて `audio-v1` に存在すること。
