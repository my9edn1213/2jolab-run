[English](README.md) | 日本語

# 2JoLab RUN

[![CI](https://github.com/my9edn1213/2jolab-run/actions/workflows/pages.yml/badge.svg)](https://github.com/my9edn1213/2jolab-run/actions/workflows/pages.yml)

走りながら TOEIC Listening Part 2 を練習するアプリです。音声はスマホから流れます。オープンイヤーや骨伝導のイヤホン向けです。

**公開デモ:** https://my9edn1213.github.io/2jolab-run/

![A / B / C の大きなボタンがある学習画面](docs/screenshots/session-answering.png)

## できること

| | |
| --- | --- |
| 音声で A / B / C | 問題のあと「エー」「ビー」「シー」と言うか、大きなボタンを押す。スキップは自分で押したときだけ。 |
| 採点 | 正解は短い上昇音、不正解は短い下降音。結果には自分の解答、正解、問題の英文が出る。 |
| 学習フィット | 心拍モニターをつなぐと 0–100 のスコア。つながなくても学習できる。 |
| オフライン PWA | 始める前に音声を端末へ保存。ホーム画面に追加できる。アカウントは不要。 |
| 練習ログ | 解答は端末に残す。ログから JSON と CSV を書き出せる。消す前に確認する。 |
| 走行距離 | スマホの GPS でセッション中の距離を測る。精度の低い値や飛んだ値は除く。位置情報を使えなくても学習はそのまま、距離は「未計測」。 |
| 累計の進捗 | 進捗画面に、累計の距離、聞いた問題数、パックごとの完了数が出る。距離を測れなかったセッションは距離の合計に入れない。 |
| 聞いた問題の振り返り | 結果に、聞いた問題をスキップも含めてすべて出す。英文と 3 つの応答も見られる。スキップは「スキップ」と表示し、採点しない。 |
| 問題パック | 自作のパックを 5 つ用意しました。Sample（5問）、Office（10問）、Daily & Travel（10問）、Meetings & Schedule（10問）、Customer & Requests（10問）。ホームの **問題パック** で 1 つだけ、または全部を順番に流せる。 |
| 心拍の目標 | ホームに、いま使っている目標、その bpm、標準（最大心拍の60%）か自分の帯かを表示します。心拍つきの解答が 30 件に届くまでは標準のままです。**標準の60%に戻す** は確認のあと標準に戻し、保存した解答は消しません。 |
| 画面をつけたまま | 学習中は画面が暗くなりません。一時停止や終了で元に戻ります。ホームにスイッチがあります。ブラウザが対応していなければ何も変わりません。 |
| 間違えた問題の復習 | **間違えた問題を復習** は、いちばん最近の採点が不正解だった問題だけを流します。正解すると一覧から外れます。解答は練習ログに通常どおり残ります。 |
| イヤホンで操作 | 学習中は Bluetooth イヤホンのボタンで操作できるようにしました（Media Session API）。再生／一時停止、次へでスキップ、前へでいまの問題を最初から。ロック画面には問題番号とパック名が出ます。 |
| 再生速度 | 0.85x / 1.0x / 1.15x / 1.25x をホームか学習画面で選べるようにしました。声の高さは変わらず、選んだ速度は保存されます。 |
| 進捗グラフ | 進捗画面に、心拍帯別（<120、120–139、140–159、160+ bpm）の正答率と、直近の日別の正答率を追加しました。いちばん正答率の高い帯を強調します。グラフはライブラリなしの SVG です。 |

自作の Part 2 が 45 問。音声は英語（米国）の合成音声で、公式問題ではありません。次に開いたときは続きから始まります。

## 画面

![マイクが聞いているときの表示](docs/screenshots/listening-cue.png)

![正解と不正解が並んだ結果画面](docs/screenshots/graded-result.png)

![心拍 106 のときスコア 100 の学習画面](docs/screenshots/fit-score.png)

採点を足す前の結果画面: [result-answers.png](docs/screenshots/result-answers.png)

## スマホでの使い方

1. **Android の Chrome**（またはパソコンの Chrome）でデモを開く。iPhone でも再生と A / B / C ボタンは使えます。心拍の接続と、このアプリの音声認識は Chrome 向けです。
2. **音声を用意する** を押し、準備完了になるまで待つ。そのあと通信が切れても、用意した音声は流れます。
3. 学習を開始する。最初に Chrome が位置情報の許可を聞きます。許可すると距離を測ります。断っても、ホームの **GPSで距離を測る** を切っても、学習はできます。オープンイヤーや骨伝導のイヤホンがあれば、それを使う。
4. 再生する。問題が終わったら、声か A / B / C で答える。正解・不正解は短い音で分かります。
5. 任意: ホームの **心拍を接続** で、Garmin の心拍配信、Xiaomi の心拍共有、チェストストラップをつなぐ。問題と問題のあいだに、ペースの短い日本語が流れます。
6. 終了すると得点と、スキップも含めて聞いた問題がすべて見られます。音声認識を使うと、音声が Google のサーバーに送られることがあります。その旨は学習画面に書いてあります。
7. ホームには、いま使っている心拍の目標とその理由が出ます。**標準の60%に戻す** で標準に戻せます（解答は消えません）。**間違えた問題を復習（N問）** は、最後に間違えた問題だけで学習を始めます。
8. **ログ** を開くと、セッション数、解答数、正答率が分かる。**Export JSON** と **Export CSV** は `2jolab-run-log-YYYYMMDD-HHMM` という名前で保存する。CSV は Excel 向けに BOM 付き UTF-8。**Clear log** は消す前に確認する。通信がなくても使える。新しい 5,000 件だけ残る。

## 技術と開発

TypeScript、Vite、Vitest。UI フレームワークは使っていません。Service Worker、Cache Storage、IndexedDB、Web Speech、Web Bluetooth の心拍サービス（`0x180D` / `0x2A37`）、Web Audio の合図音。仕様は [`specs/001-run-toeic-listening`](specs/001-run-toeic-listening/spec.md) にあり、[GitHub Spec Kit](https://github.com/github/spec-kit) で書いています。

### コマンド

CI と同じ Node.js 22 です。

```bash
npm ci
npm run dev       # http://localhost:5173/
npm test
npm run build     # 本番の base は /2jolab-run/
npm run preview   # http://localhost:4173/2jolab-run/
```

`npm run dev` は `/` で開きます。本番ビルドは Vite の `base` を `/2jolab-run/` にするので、GitHub Pages でも画像や音声の場所がずれません。

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) は、プルリクエストと `main` への push で `npm test` と `npm run build` を実行します。公開はしません。公開サイトは [`gh-pages`](https://github.com/my9edn1213/2jolab-run/tree/gh-pages) ブランチです。本番ビルドの中身と `.nojekyll` を、fast-forward で置きます。`github-pages` の環境は `main` からのデプロイを許可していません。

### 学習フィット

| | |
| --- | --- |
| 年齢 | 初期値は 44 |
| 最大心拍 | `220 − 年齢`。手入力もできる |
| 標準の目標 | 最大心拍の 60%。そこでスコアは 100 |
| 下がり方 | 最大心拍の ±15% 離れるとおよそ 50（`sigma = 0.15 × 最大心拍 / sqrt(2 ln 2)`） |
| 平滑化 | 直近 10 秒の平均 |
| 自分の目標 | 採点できた解答が 30 件を超えると、正答率がいちばん高い 10 bpm 幅へ移る。同点なら反応が速い方。画面は「標準」か「あなた」。戻しても数える解答が変わるだけで、保存した解答は残る |
| 音声 | 初期状態でオン。70 未満で、心拍が高ければペースを落とす、低ければ上げてよい、と伝える。オフにもできる |

結果画面には、平均スコア、4 つのゾーンにいた時間、10 bpm ごとの正答率も出ます。結果画面には、そのセッションで走った距離も、聞いた問題数の隣に出ます。

## Grok で作った

全体の進行は Grok Bot です。

最初の MVP は自分の PC で作りました。Grok Bot が Cursor CLI を動かし、Spec Kit の順で進めています。[仕様](specs/001-run-toeic-listening/spec.md) → [計画](specs/001-run-toeic-listening/plan.md) → [タスク](specs/001-run-toeic-listening/tasks.md) → 実装。そのコミットが `c7b3ae9` です。同じ PC で、`/2jolab-run/` のサブパス、無音だったサンプル音声、古い音声キャッシュの置き換えまで直しました。

音声での A / B / C はプルリクエスト [#1](https://github.com/my9edn1213/2jolab-run/pull/1) で、Grok Build のクラウドエージェントが実装しました。その後の採点、学習フィット、この文書も同じ進め方です。経緯は [`docs/DEVLOG.md`](docs/DEVLOG.md) にあります。

## これからのこと

続きは [未完了の Issue](https://github.com/my9edn1213/2jolab-run/issues) に書いてあります。

| | 状態 |
| --- | --- |
| 走行距離（US2） | v0.6.1 で対応。`watchPosition` で測り、セッションとログの書き出しに入る。 |
| 累計の進捗（US3） | v0.6.1 で対応。累計の距離、聞いた問題数、サンプルの完了数。 |
| 聞いた問題の英文（US4） | v0.7.0 で対応。答えた問題もスキップした問題も結果に出る。スキップは採点しない。解説はない。 |
| Part 2 のパック追加 | v0.7.0 と v0.9.0 で対応。Office、Daily & Travel、Meetings & Schedule、Customer & Requests の 40 問を追加しました。音声は `scripts/generate-audio-edge.py` で作っています。 |
