# Contract: 音声事前キャッシュ API

セッション開始前に必要な音声を端末へ用意し、走行中オフライン再生を保証する境界。

## AudioCache

| Method | Input | Output | Notes |
|--------|-------|--------|-------|
| `ensureCached(urls)` | `string[]` | `Promise<CacheResult>` | 全 URL が利用可能になるまで待つ。失敗はエラーまたは `ok: false` |
| `isCached(urls)` | `string[]` | `Promise<boolean>` | すべてキャッシュ済みなら `true` |
| `cachedCount(urls)` | `string[]` | `Promise<{ ready: number; total: number }>` | 進捗 UI 用 |

```ts
type CacheResult =
  | { ok: true }
  | { ok: false; failedUrls: string[]; message: string };
```

## 振る舞い

1. **開始ゲート**: `ensureCached` が `ok: true` になるまでセッションを `active` にしてはならない。
2. **オフライン**: キャッシュ済み URL はネットワークなしで `HTMLAudioElement` により再生できる（SW が Cache Storage から応答）。
3. **バージョン**: キャッシュ名に版を含め、教材更新時は旧キャッシュを破棄できること。現行の音声キャッシュ名は `audio-v3`（応答の言い回しを直したため）。アプリシェルは `app-shell-v6`。

## Service Worker 連携

- アプリシェルと音声は別キャッシュ名でも同一 SW でもよい。
- 音声リクエストは Cache First（キャッシュヒットを優先、なければネットワーク→キャッシュ書き込みは `ensureCached` 経路で行う）。
- 走行中の再生パスはキャッシュヒット前提。ミス時も学習を落とさないよう、開始ゲートでミスを防ぐ。

## テスト観点

- `isCached` / `ensureCached` の成功・部分失敗を、Cache Storage をモックして検証できること。
- URL リストが空のときは直ちに成功。
