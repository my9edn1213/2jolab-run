# Contract: 制約語彙の音声解答

走行中の A/B/C 入力。認識器は境界で注入し、写像と再試行判定は純粋関数にする。UI テストや実マイクには依存しない。

## 写像

`mapTranscriptToChoice(transcript: string)`

| 入力 | 結果 |
|------|------|
| 空、空白のみ、句読点のみ | `{ ok: false, reason: "empty" }` |
| 発話全体が制約語彙の 1 トークン | `{ ok: true, choice: "A" \| "B" \| "C" }` |
| それ以外（「こんにちは」、"see"、"be"、文中の単語を含む） | `{ ok: false, reason: "out-of-vocab" }` |

正規化は NFKC、小文字化、ひらがな→カタカナ、端の句読点除去、連続する長音の折りたたみ。トークンの連結はしない（"be e" を "bee" にしない）。

### 語彙（正規化後）

| Choice | トークン |
|--------|----------|
| A | `a` `ay` `alpha` `alfa` `one` `1` `エー` `エイ` `エ` `アルファ` `ワン` |
| B | `b` `bee` `bravo` `two` `2` `ビー` `ビイ` `ビ` `ブラボー` `ツー` `トゥー` `トゥ` |
| C | `c` `cee` `charlie` `three` `3` `シー` `シイ` `シ` `チャーリー` `スリー` |

`bee` / `cee` は文字名として採用する。`be` / `see` / `sea` は採用しない。

SpeechGrammar は使わない。認識器は代替候補をそのまま返し、採否は上記フィルタで決める。

## 採否

`decideFromAlternatives(alternatives, priorFailures)`

- 語彙に一致し、信頼度が閾値以上（既定 0.6）の候補があれば、そのうち最も高い信頼度を採用する。
- 信頼度が 0 以下または非数のときは「未報告」とし、語彙一致なら採用する（Android Chrome が 0 固定になることがある）。
- 正の信頼度が閾値未満の語彙一致は `low-confidence`。
- 不一致は `empty` または `out-of-vocab`。
- 失敗が既定 3 回に達したら `fallback-buttons`。それ未満は `retry`。

## 認識器

```ts
interface SpeechRecognizer {
  isSupported(): boolean;
  listenOnce(options?: { signal?: AbortSignal }): Promise<ListenOutcome>;
  abort(): void;
}
```

`ListenOutcome.status` は `result` | `no-speech` | `not-allowed` | `unavailable` | `aborted` | `error`。

`collectVoiceChoice(recognizer, options)` は注入した認識器だけで次のいずれかを返す。

| status | 意味 |
|--------|------|
| `accepted` | 採用した choice と、一致した transcript |
| `fallback` | 再試行上限。画面ボタンへ |
| `denied` | マイク拒否。以降の自動聞き取りはしない |
| `unavailable` | API なし、または音声入力を使えない |
| `aborted` | ボタン解答・スキップ・一時停止などで中断 |

本番の実装は `createWebSpeechRecognizer`。言語は `ja-JP`、`continuous = false`、`interimResults = false`、`maxAlternatives >= 2`。文法は設定しない。

## セッション進行

- 問題音声の `ended` のあとだけ自動聞き取りを始める。開始時に短いビープと、聞いていることが分かる表示を出す。
- 有効な解答（音声またはボタン）か、明示的なスキップまで次の問題へ進まない。
- スキップは `QuestionAnswer` を書かない。
- 画面には常に大きな A/B/C とスキップを出す。
- セッション画面に、Web Speech が音声を Google のサーバーへ送る場合があることを表示する。

## 保存

採用した解答は [storage-api.md](./storage-api.md) の `AnswerRepository` へ書く。結果画面は `listBySession` の行を、問題ラベル・選択・入力方法・時刻で示す。
