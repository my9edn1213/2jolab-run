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

## 2026-12-13 — GPS distance and progress totals

I added GPS distance. While a session runs, the app watches the phone's position and adds up the distance. Readings less accurate than 30 m are dropped, and so is any reading that would mean moving faster than 12 m/s. The result screen shows the distance next to the questions heard, and the session distance is also a column in the log export. If location is denied or missing, listening, answering, and grading work the same and the distance stays 未計測. The home screen has a switch to turn GPS off.

I also filled in the 進捗 screen. It shows total distance, questions heard, and how much of the Part 2 sample is done. Sessions with no measured distance count toward questions heard but not toward distance. With no sessions yet, it offers to start the first one. The app shell cache is `app-shell-v9`.

## 2026-12-13 — Transcripts for every question and two new packs

I made the result screen list every question I heard in the session, in order, including the ones I skipped. Each one shows the English question and the three spoken responses. A skip is labeled スキップ, says which choice was correct, and is not graded, so the score only counts answers. If I hear nothing, the result still says so and offers to start again. There are no explanations.

I also added two original Part 2 packs: Office (10 items) and Daily & Travel (10 items), with WH-questions, yes/no and tag questions, choice questions, suggestions, and indirect answers. I wrote `scripts/generate-audio-edge.py` to speak each item straight from the manifest with two en-US neural voices (question, then A, B, C), so the audio always matches the transcript and choices. The new files are MP3, about 20 seconds and 120 KB each. The first five items keep their WAV audio and ids, so answers saved against them still load. 問題パック on the home screen plays one pack or all of them in order; 進捗 shows completion per pack. The app shell cache is `app-shell-v10`.

## 2026-12-13 — Heart-rate target, screen stays on, review missed questions

I added a heart-rate target readout to the home screen. It shows the target in use, its bpm, and whether it is the standard 60% guide or my own band, with a line on why. With fewer than 30 graded heart-rate answers it stays on the guide and says how many more it needs. 標準の60%に戻す asks first, then stores a reset time in the heart settings. Answers saved before that time stop counting toward the personal band, but nothing is deleted.

I also made the screen stay on while a session plays, using the Screen Wake Lock API. It lets go on pause and on end, asks again when the page becomes visible, and quietly does nothing if the browser has no Wake Lock or refuses. A switch on the home screen turns it off.

Last, 間違えた問題を復習（N問）. The list is built from the practice log: a question is in it when its latest graded answer was wrong, so one correct answer in a review takes it off. Skips are not in the log, so they never count. The review plays only those questions, makes sure their audio is on the phone, writes answers to the log like any session, and does not move my saved place in the packs. The app shell cache is `app-shell-v11`.

## 2026-12-13 — Earphone controls, playback speed, charts, and 20 more questions

I added earphone controls with the Media Session API. While a session runs, play/pause on my Bluetooth earphones plays or pauses the question, next skips to the next one, and previous starts the current question again from the top. The lock screen shows the question number and pack, the play state follows the player, and the handlers are removed when the session ends. Browsers without Media Session just keep the on-screen buttons.

I added a playback speed setting: 0.85x, 1.0x, 1.15x, and 1.25x, on the home screen and as four buttons on the session screen. The speed is saved, applied at once, and applied again each time a new question loads, with the pitch kept natural where the browser supports it.

I added two charts to 進捗, drawn as plain SVG from the practice log: accuracy by heart-rate band (<120, 120–139, 140–159, 160+ bpm) with the best band highlighted, and accuracy for up to 14 recent days that have graded answers. With no data each chart is one short line.

Last, two more original packs, Meetings & Schedule and Customer & Requests (q26–q45), with audio made by `scripts/generate-audio-edge.py`. The correct answers are split 7/7/6 across A/B/C. Earlier ids and audio are unchanged, so saved progress and logs still match. The app shell cache is `app-shell-v12`.

## Roadmap

Still open in [`tasks.md`](../specs/001-run-toeic-listening/tasks.md). None of these block a listening session.

### US2 and US3 — done

GPS distance and progress totals shipped in v0.6.1 (see above).

### Heart-rate target, screen stays on, review — done

Shipped in v0.8.0 (see above). Issue #11 (voice answers on iPhone) is still open.

### US4 — Transcript and answer key

The result screen now shows the score, your choice, the correct choice, and the question text for each saved answer. A short tone plays as soon as you answer. Skips are not graded. Sessions saved before the key existed still open: the grade is computed from the current manifest, and a question with no key is listed as ungraded. Since v0.7.0 skipped questions are listed too. There is still no explanation text.

Manual checks V1–V8 in [`quickstart.md`](../specs/001-run-toeic-listening/quickstart.md) are still a phone pass, not an automated suite.
