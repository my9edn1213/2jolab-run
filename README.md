# 2JoLab RUN

[![CI](https://github.com/my9edn1213/2jolab-run/actions/workflows/pages.yml/badge.svg)](https://github.com/my9edn1213/2jolab-run/actions/workflows/pages.yml)

TOEIC Listening Part 2 practice for a run. Question audio plays through the phone, including open-ear and bone-conduction headphones. After each question, answer A, B, or C by voice or with the large on-screen buttons.

**Live demo:** https://my9edn1213.github.io/2jolab-run/

## Screenshots

Large A / B / C targets stay on screen while the question plays. Skip and end are one tap.

![Session screen with A, B, and C buttons](docs/screenshots/session-answering.png)

When the audio ends, a cue shows that the microphone is listening.

![Listening cue while the microphone is open](docs/screenshots/listening-cue.png)

The result screen lists what was heard and how each answer was entered. Distance is still unmeasured.

![Result screen with a saved button answer](docs/screenshots/result-answers.png)

After the session, the result shows the score, whether each answer was right, and the English question.

![Graded result with one correct answer and one incorrect answer](docs/screenshots/graded-result.png)

With a heart-rate monitor connected, the session shows a large fit score and the current bpm.

![Fit score of 100 at 106 bpm during a session](docs/screenshots/fit-score.png)

## Features

- Five original Part 2 items. The audio is synthesized en-US speech, not official TOEIC material.
- Audio is saved on the device before the session. Playback continues offline.
- Play, pause, skip, and end. Controls are sized for one hand while moving.
- Voice answers use Chrome's Web Speech API. The result is filtered after recognition to a fixed vocabulary: A/B/C, エー/ビー/シー and the usual readings, alpha/bravo/charlie, one/two/three, and 1/2/3. SpeechGrammar is not used. Words such as "see", "be", and 「こんにちは」 are not treated as answers.
- If recognition fails a few times, or the microphone is denied, the same A / B / C buttons and skip still finish the session.
- Each accepted answer (question, choice, voice or button, time) is stored in IndexedDB. The correct choice lives on the question, not in the saved answer, so older sessions still open.
- A correct answer plays a short rising tone. A wrong answer plays a short falling tone. Both are brief enough to finish before the next question.
- The result screen shows the score as a count and a percentage, then each response with your choice, the correct choice, and the English question. An answer with no key is listed without a score.
- The next session resumes at the saved question.
- Installable PWA (web app manifest and a service worker).
- Optional heart-rate fit score from any standard Bluetooth heart-rate broadcaster. The app still runs with no sensor.

## Heart-rate fit score

Connect from the home screen with **心拍を接続**. The browser must support Web Bluetooth (Chrome on Android or desktop). iPhone shows a short explanation and the rest of the app stays usable. The button looks for the standard Heart Rate service (`0x180D`) and reads measurement `0x2A37`, including both the 8-bit and 16-bit formats. That covers Garmin Broadcast Heart Rate, Xiaomi heart-rate sharing, and chest straps. Disconnects can be retried. Learning never waits on the sensor.

Age defaults to 44. Maximum heart rate is `220 - age` unless you type an override. The guide target is 60% of that maximum. The score is 100 on the target and falls off as a Gaussian, about 50 when you are 15% of max away from the target (`sigma = 0.15 × HRmax / sqrt(2 ln 2)`). Beats are averaged over the last 10 seconds.

Each answer stores the smoothed heart rate, the score, whether it was correct, and the response time. After 30 graded answers, the target moves to the 10 bpm band where accuracy is highest (a tie prefers the faster replies). The screen says whether the target is the standard guide（標準）or yours（あなた）.

Between questions, and only if the cue toggle is on, a short Japanese line plays after the correct/incorrect tone and before the next question or the microphone: 「スコア82、いいペースです」, or, when the score is under 70, 「少しペースを落とすと覚えやすくなります」 or 「もう少しペースを上げてもOKです」.

The result screen adds the average score, time in four heart-rate zones, and accuracy in each 10 bpm band for that session.

The session screen states that Web Speech may send audio to Google.

## Not in this version

These are specified in [`specs/001-run-toeic-listening`](specs/001-run-toeic-listening/spec.md) and not built yet:

- **US2 — GPS distance.** The result line says the distance was not measured.
- **US3 — progress totals.** The progress screen is a placeholder. The home screen already shows the resume position.

Answer keys and the English question text (the part of US4 a runner needs after a session) are on the result screen. Skipped questions are not graded.

## Tech stack

TypeScript, Vite, and Vitest. No UI framework. Browser APIs only: Service Worker, Cache Storage, IndexedDB, HTML audio, Web Speech, and the Web Audio cue. Specifications live in `specs/001-run-toeic-listening` and were written with [GitHub Spec Kit](https://github.com/github/spec-kit).

## Run, test, and build

Node.js 22, the version used in CI.

```bash
npm ci
npm run dev       # http://localhost:5173/
npm test
npm run build     # production base path is /2jolab-run/
npm run preview   # http://localhost:4173/2jolab-run/
```

`npm run dev` serves the app at `/`. The production build sets Vite `base` to `/2jolab-run/` so asset, content, and service-worker URLs work on GitHub Pages. Prepare audio in the app before starting a session. After that, cached questions play with the network off. There is no account.

## Continuous integration

On every pull request and every push to `main`, [`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs `npm test` and `npm run build`.

The live site is the [`gh-pages`](https://github.com/my9edn1213/2jolab-run/tree/gh-pages) branch. GitHub's `github-pages` environment does not allow `main` to deploy, so this workflow does not publish. A production update is a fast-forward commit on `gh-pages`: the `npm run build` output, plus `.nojekyll`.

## Built with Grok

Grok Bot orchestrated the whole flow.

The MVP was generated first on the owner's PC. Grok Bot drove Cursor CLI through the GitHub Spec Kit loop in [`specs/001-run-toeic-listening`](specs/001-run-toeic-listening/spec.md):

1. **Specify** — [`spec.md`](specs/001-run-toeic-listening/spec.md)
2. **Plan** — [`plan.md`](specs/001-run-toeic-listening/plan.md), research, data model, and contracts
3. **Tasks** — [`tasks.md`](specs/001-run-toeic-listening/tasks.md)
4. **Implement** — User Story 1: listen, cache the audio, resume

That is commit `c7b3ae9` ("2JoLab RUN English MVP"). The same local setup then fixed the GitHub Pages subpath, replaced silent placeholders with spoken audio, and bumped the audio cache so phones would not keep the silent files.

Constrained voice A/B/C answering is pull request [#1](https://github.com/my9edn1213/2jolab-run/pull/1). A Grok Build cloud agent implemented it. This polish — the README, development log, license, package metadata, content and resume tests, and the home-screen credit — was also done by a Grok Build cloud agent. Grok Bot orchestrated both.

The milestone list and the remaining user stories are in [`docs/DEVLOG.md`](docs/DEVLOG.md).

## 日本語

### これは何か

走りながら TOEIC Listening Part 2 を練習する PWA です。音声はスマートフォンの通常の出力から流れます。オープンイヤーや骨伝導イヤホン（Shokz など）を想定しています。問題の音声が終わると、短い合図のあとマイクが「エー」「ビー」「シー」などを聞き取ります。聞き取れないときや、マイクを拒否したときは、画面の大きな A / B / C ボタンとスキップで進めます。

**公開デモ:** https://my9edn1213.github.io/2jolab-run/

### いまできること

- 自作英文 5 問。音声は英語（米国）の合成音声で、公式問題ではありません。
- 開始前に音声を端末へ保存し、走行中はオフラインで再生します。
- 再生、一時停止、スキップ、終了。走行中に片手で押せる大きさです。
- 音声認識の結果は、決めた語彙だけを A / B / C に対応させます。「see」「be」「こんにちは」は解答にしません。
- 解答は IndexedDB に残ります。正解は問題側にあり、古いセッションもそのまま開けます。
- 正解は短い上昇音、不正解は短い下降音です。画面を見なくても分かります。
- 結果画面に得点（たとえば 1/2 と 50%）、自分の解答、正解、問題の英文が出ます。
- 次のセッションは続きの問題から始まります。
- ホーム画面に追加できる PWA です。

音声認識を使うと、音声が Google のサーバーに送られる場合があります。画面にその旨を表示しています。

距離の GPS 計測（US2）と累計進捗（US3）はこれからです。結果画面の距離は「未計測」です。解答の採点と問題文の表示は結果画面にあります。心拍モニターをつなぐと、学習フィット（0–100）と今の bpm が出ます。未接続でも学習できます。Chrome 以外、とくに iPhone では Web Bluetooth が使えない旨を表示します。

### 動かし方

```bash
npm ci
npm run dev       # http://localhost:5173/
npm test
npm run build     # 本番の base は /2jolab-run/
npm run preview   # http://localhost:4173/2jolab-run/
```

### Grok との開発

Grok Bot が全体を進行しました。初版の MVP は、所有者の PC 上で Grok Bot が Cursor CLI を動かし、GitHub Spec Kit（spec → plan → tasks → implement）で生成しました。音声での A / B / C 解答（[PR #1](https://github.com/my9edn1213/2jolab-run/pull/1)）と、この README を含む整備は Grok Build のクラウドエージェントが行いました。経緯は [`docs/DEVLOG.md`](docs/DEVLOG.md) に書いてあります。
