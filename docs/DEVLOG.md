# Development log

Honest milestones from the git history of [2JoLab RUN](https://github.com/my9edn1213/2jolab-run). Dates are the commit dates. The spec for all of this is [`specs/001-run-toeic-listening`](../specs/001-run-toeic-listening/spec.md).

Grok Bot orchestrated the flow. I generated the MVP on my own PC with Cursor CLI. Pull request #1 and the 2026-12-06 polish were done by Grok Build cloud agents.

## 2026-11-29 — MVP (User Story 1)

`c7b3ae9` — **2JoLab RUN English MVP (Spec Kit: spec/plan/tasks + US1)**

Spec Kit artifacts (spec, plan, tasks) and a working Part 2 session: load the sample manifest, cache audio before start, play / pause / end, record how many questions were heard, and resume at the saved cursor. Installable PWA shell. No GPS, no voice answers yet. I generated it on my own PC: Grok Bot drove Cursor CLI through specify → plan → tasks → implement.

## 2026-11-29 — GitHub Pages subpath

`b9b682e` — **Make the PWA work under GitHub Pages subpath /2jolab-run/.**

The production Vite `base` is `/2jolab-run/` only. Content, audio, and the service worker resolve through `import.meta.env.BASE_URL` and the worker's scope, so an install from https://my9edn1213.github.io/2jolab-run/ can fetch its files. Local `npm run dev` stays at `/`.

## 2026-11-29 — Spoken sample audio

`ac2c822` — **Replace silent Part 2 placeholders with SAPI en-US speech.**

The first audio files were silent placeholders. `scripts/generate-audio.ps1` synthesizes each question plus its A / B / C choices as 22 kHz mono WAV. The lines are original demo English, not official TOEIC items.

## 2026-11-29 — Audio cache v2

`fe842fc` — **Bump audio cache to v2 so silent placeholders are not reused.**

Phones that had already cached the silent files would have kept playing them. The cache name moved from `audio-v1` to `audio-v2`, and the service worker drops retired cache names on activate.

## 2026-11-29 — Constrained voice A/B/C (PR #1)

`f9ab704` — **Add constrained voice A/B/C answers during listening (#1)**

Pull request [#1](https://github.com/my9edn1213/2jolab-run/pull/1), implemented by a Grok Build cloud agent. A question advances only after a valid choice or an explicit skip. Web Speech results are post-filtered onto the fixed vocabulary. Low confidence or an out-of-vocabulary phrase is retried a few times, then the runner is sent to the on-screen buttons. Microphone denial still completes a session. Answers are an IndexedDB store (database v2) and appear on the result screen. The app shell cache moved to `app-shell-v3`. The Pages workflow started running on pull requests. That workflow's deploy step cannot publish: the `github-pages` environment rejects deploys from `main`, and the live site is the `gh-pages` branch.

## 2026-12-06 — Repository polish

Grok Build cloud agent, still orchestrated by Grok Bot.

- English-first README, with a Japanese section, screenshots, and a CI badge.
- This log.
- MIT license (Copyright 2026 2JoLab) and `package.json` description, repository, homepage, license, and keywords. `private` was removed; the app is not an npm library, and nothing in the scripts depended on that flag.
- Tests for the content manifest parser, the shipped sample, and the resume cursor. Home and progress text is escaped before it is inserted, matching the session and result screens.
- Home screen credit linking to the [Built with Grok](../README.md#built-with-grok) section. App shell cache is `app-shell-v4` so installed phones drop the previous shell.
- CI now runs test and build only. The failing Actions deploy was removed because this repo publishes by committing the production build to `gh-pages`.

## 2026-12-08 — Practice log

I added a practice log on the phone. Each answer is stored locally, and when a session ends I write that session's fit score onto those rows. From ログ I can export JSON or CSV, or clear the log after a confirm. The app shell cache is `app-shell-v8`.

## Roadmap

Still open in [`tasks.md`](../specs/001-run-toeic-listening/tasks.md). None of these block a listening session.

### US2 — GPS distance (P2)

Tasks T028–T032. Haversine distance from `watchPosition`, stored on the session, shown next to the listened count. If location is denied, distance stays unmeasured and listening still works. The result screen already reserves that line: 「未計測（位置情報は後続機能）」. Wearables and Gadgetbridge are out of scope.

### US3 — Progress totals (P3)

Tasks T033–T036. A `ProgressSummary` over stored sessions: total distance (ignoring null), total questions heard, and how far the Part 2 sample has been completed. The progress screen should show an empty state that leads into the first session. Today it only says the detail view is later.

### US4 — Transcript and answer key

The result screen now shows the score, your choice, the correct choice, and the question text for each saved answer. A short tone plays as soon as you answer. Skips are not graded. Sessions saved before the key existed still open: the grade is computed from the current manifest, and a question with no key is listed as ungraded. There is still no explanation text.

Manual checks V1–V8 in [`quickstart.md`](../specs/001-run-toeic-listening/quickstart.md) are still a phone pass, not an automated suite.
