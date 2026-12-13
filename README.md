English | [日本語](README.ja.md)

# 2JoLab RUN

[![CI](https://github.com/my9edn1213/2jolab-run/actions/workflows/pages.yml/badge.svg)](https://github.com/my9edn1213/2jolab-run/actions/workflows/pages.yml)

TOEIC Listening Part 2 practice you can do on a run. Audio plays through the phone, including open-ear headphones.

**Live demo:** https://my9edn1213.github.io/2jolab-run/

![Session screen with A, B, and C buttons](docs/screenshots/session-answering.png)

## Features

| | |
| --- | --- |
| Voice A/B/C | After each question, say エー / ビー / シー, or tap the large buttons. Skip is explicit. |
| Grading | A short rising or falling tone, then your choice, the correct choice, and the English question on the result screen. |
| Heart-rate fit score | Optional 0–100 score from a standard Bluetooth heart-rate monitor. The app works with no sensor. |
| Offline PWA | Cache the audio before you start. Add it to the home screen. No account. |
| Practice log | I keep each answer on the phone. From ログ I can export JSON or CSV, or clear the log. |
| GPS distance | The phone's GPS measures how far I ran during a session. Noisy readings and jumps are dropped. If location is off, practice works the same and the distance stays unmeasured. |
| Progress totals | 進捗 shows total distance, questions heard, and how much of each pack I have finished. Sessions without a measured distance are left out of the distance total. |
| Review every question | The result lists every question I heard, skips included, with the English question and the three responses. A skip is shown as スキップ and is not graded. |
| Question packs | Five original packs: Sample (5), Office (10), Daily & Travel (10), Meetings & Schedule (10), and Customer & Requests (10). 問題パック on the home screen plays one pack, or all of them in order. |
| Heart-rate target | The home screen shows the target I am using, its bpm, and whether it is the standard 60% guide or my own band. Below 30 graded answers it stays on the guide. 標準の60%に戻す goes back to the guide after a confirm and keeps my saved answers. |
| Screen stays on | While a session plays, the screen stays awake. Pausing or ending lets it sleep again. There is a switch on the home screen, and nothing changes if the browser has no Wake Lock. |
| Review missed questions | 間違えた問題を復習 replays the questions whose latest graded answer was wrong. Get one right and it leaves the list. Answers go into the practice log like any other session. |
| Earphone buttons | During a session, Bluetooth earphone buttons work through the Media Session API: play/pause, next skips to the next question, previous replays the current one. The lock screen shows the question and pack. |
| Playback speed | 0.85x, 1.0x, 1.15x, or 1.25x, from the home screen or the session screen. The pitch stays natural and the choice is remembered. |
| Progress charts | 進捗 draws accuracy by heart-rate band (<120, 120–139, 140–159, 160+ bpm) with the best band highlighted, and accuracy for my recent active days. Plain SVG, no chart library. |

45 original Part 2 items, synthesized en-US speech. Not official TOEIC material. The next session resumes where you left off.

## Screenshots

![Listening cue while the microphone is open](docs/screenshots/listening-cue.png)

![Graded result with one correct answer and one incorrect answer](docs/screenshots/graded-result.png)

![Fit score of 100 at 106 bpm during a session](docs/screenshots/fit-score.png)

An earlier result screen, before grading: [result-answers.png](docs/screenshots/result-answers.png).

## How to use on a phone

1. Open the demo in **Chrome on Android** (or desktop Chrome). iPhone can play and tap A/B/C; Web Bluetooth and this app’s voice recognizer are Chrome features.
2. Tap **音声を用意する** and wait until the audio is ready. After that, those files play with the network off.
3. Start the session. Use open-ear or bone-conduction headphones if you have them.
4. The first time, Chrome asks for location so the app can measure distance. You can say no, or turn off **GPSで距離を測る** on the home screen. Practice works either way.
5. Press play. When the question ends, answer by voice or with A / B / C. You will hear a short tone for right or wrong.
5. Optional: on the home screen, **心拍を接続** for a heart-rate monitor (Garmin broadcast, Xiaomi sharing, or a chest strap). A Japanese pace line can play between questions.
6. End the session to see the score and every question you heard, including skips. Web Speech may send audio to Google; the session screen says so.
7. The home screen shows the heart-rate target I am using and why. **標準の60%に戻す** goes back to the guide and keeps my answers. **間違えた問題を復習（N問）** starts a session with only the questions I last got wrong.
8. Open **ログ** for a count of sessions, answers, and accuracy. **Export JSON** and **Export CSV** download `2jolab-run-log-YYYYMMDD-HHMM`. CSV is UTF-8 with a BOM. **Clear log** asks before deleting. The log stays on the phone, including offline, and keeps the newest 5,000 answers.

## Tech stack

TypeScript, Vite, Vitest. No UI framework. Service Worker, Cache Storage, IndexedDB, Web Speech, Web Bluetooth Heart Rate (`0x180D` / `0x2A37`), and Web Audio tones. Specs: [`specs/001-run-toeic-listening`](specs/001-run-toeic-listening/spec.md), written with [GitHub Spec Kit](https://github.com/github/spec-kit).

### Dev commands

Node.js 22, the version CI uses.

```bash
npm ci
npm run dev       # http://localhost:5173/
npm test
npm run build     # production base is /2jolab-run/
npm run preview   # http://localhost:4173/2jolab-run/
```

`npm run dev` serves at `/`. The production build uses Vite `base` `/2jolab-run/` so GitHub Pages can load the assets.

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs `npm test` and `npm run build` on pull requests and on pushes to `main`. It does not publish. The live site is the [`gh-pages`](https://github.com/my9edn1213/2jolab-run/tree/gh-pages) branch: a fast-forward commit of the production build, plus `.nojekyll`. The `github-pages` environment does not allow deploys from `main`.

### Heart-rate score

| | |
| --- | --- |
| Age | 44 by default |
| HRmax | `220 − age`, or a number you type |
| Guide target | 60% of HRmax. Score is 100 there |
| Falloff | About 50 at ±15% of HRmax (`sigma = 0.15 × HRmax / sqrt(2 ln 2)`) |
| Smoothing | Mean of the last 10 seconds |
| Personal target | After 30 graded answers, the 10 bpm band with the best accuracy (a tie prefers faster replies). The screen says 標準 or あなた. Resetting only changes which answers count; saved answers stay |
| Cue | On by default. Under 70: slow down if HR is high, or speed up if it is low. Off if you toggle it |

The result screen adds the average score, time in four zones, and accuracy by heart-rate band. The result screen also shows the distance for the session, next to the number of questions heard.

## Built with Grok

Grok Bot orchestrated the whole flow.

I generated the MVP on my own PC. Grok Bot drove Cursor CLI through Spec Kit: [spec](specs/001-run-toeic-listening/spec.md) → [plan](specs/001-run-toeic-listening/plan.md) → [tasks](specs/001-run-toeic-listening/tasks.md) → implement. That is commit `c7b3ae9`. On that same PC I then fixed the `/2jolab-run/` subpath, replaced silent placeholders with spoken audio, and bumped the audio cache.

Voice A/B/C answering is pull request [#1](https://github.com/my9edn1213/2jolab-run/pull/1), done by a Grok Build cloud agent. Later polish (grading, the fit score, and these docs) was done the same way. Milestones: [`docs/DEVLOG.md`](docs/DEVLOG.md).

## Roadmap

Tracked in the [open issues](https://github.com/my9edn1213/2jolab-run/issues).

| | Status |
| --- | --- |
| GPS distance (US2) | Done in v0.6.1. Uses `watchPosition`, saved on the session and as a column in the log export. |
| Progress totals (US3) | Done in v0.6.1. Total distance, questions heard, and sample completion. |
| Transcript of every question (US4) | Done in v0.7.0. Answered and skipped questions are listed. Skips are not graded. No explanations. |
| Heart-rate target (#12) | Done in v0.8.0. Shows the target in use and resets it to the 60% guide. |
| Screen Wake Lock | Done in v0.8.0. The screen stays on during a session. |
| Review missed questions | Done in v0.8.0. Replays questions whose latest graded answer was wrong. |
| More Part 2 packs | Done in v0.7.0 and v0.9.0. Office, Daily & Travel, Meetings & Schedule, and Customer & Requests: 40 items with audio made by `scripts/generate-audio-edge.py`. |
