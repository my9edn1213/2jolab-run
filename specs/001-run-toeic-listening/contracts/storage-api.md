# Contract: 端末内ストレージ API

学習履歴・続き位置の永続化境界。実装は IndexedDB。呼び出し側は本契約のみに依存する。

## Types（論理）

```ts
type DistanceStatus = "measured" | "partial" | "unavailable";

interface LearningSession {
  id: string;
  contentId: string;
  startedAt: string; // ISO 8601
  endedAt: string | null;
  status: "ready" | "active" | "ended";
  heardQuestionIds: string[];
  listenedCount: number;
  distanceMeters: number | null;
  distanceStatus: DistanceStatus;
  cursorQuestionId: string | null;
}

interface LearnerProgress {
  contentId: string;
  nextQuestionId: string | null;
  completedQuestionIds: string[];
  updatedAt: string; // ISO 8601
}

type Choice = "A" | "B" | "C";
type AnswerInputMethod = "voice" | "button";

interface QuestionAnswer {
  id: string;
  sessionId: string;
  questionId: string;
  choice: Choice;
  inputMethod: AnswerInputMethod;
  answeredAt: string; // ISO 8601
}
```

## SessionRepository

| Method | Input | Output | Notes |
|--------|-------|--------|-------|
| `save(session)` | `LearningSession` | `Promise<void>` | upsert |
| `getById(id)` | `string` | `Promise<LearningSession \| null>` | |
| `listByContent(contentId)` | `string` | `Promise<LearningSession[]>` | `startedAt` 昇順または降順を実装で固定しドキュメント化 |
| `getActive()` | — | `Promise<LearningSession \| null>` | `status === "active"` が複数なら最新 1 件。通常は高々 1 |

## ProgressRepository

| Method | Input | Output | Notes |
|--------|-------|--------|-------|
| `get(contentId)` | `string` | `Promise<LearnerProgress \| null>` | 未開始なら `null` |
| `save(progress)` | `LearnerProgress` | `Promise<void>` | upsert |

## AnswerRepository

| Method | Input | Output | Notes |
|--------|-------|--------|-------|
| `save(answer)` | `QuestionAnswer` | `Promise<void>` | upsert。`choice` が A/B/C 以外、または `inputMethod` が `voice`/`button` 以外なら拒否 |
| `listBySession(sessionId)` | `string` | `Promise<QuestionAnswer[]>` | `answeredAt` 昇順。他セッションの行は含めない |

スキップは解答行にしない。

## 不変条件

1. `listenedCount` は `heardQuestionIds` のユニーク数と一致させる（初版ルール）。
2. セッション終了時、`completedQuestionIds` は既存 ∪ 当該セッションのユニーク `heardQuestionIds`。
3. `nextQuestionId` はコンテンツ順序上、未完了の先頭。全完了なら `null`。
4. 永続化失敗は握りつぶさず、呼び出し側が扱えるエラーとして返す。
5. `QuestionAnswer.choice` は `"A" | "B" | "C"`、`inputMethod` は `"voice" | "button"`。識別子と `answeredAt` は非空。

## テスト観点

- リポジトリ実装は `IDBFactory`（または同等ポート）を注入できること。
- メモリ実装で契約テスト可能であること。
