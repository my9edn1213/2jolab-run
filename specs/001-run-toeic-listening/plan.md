# Implementation Plan: 走りながらTOEICリスニング学習

**Branch**: `001-run-toeic-listening` | **Date**: 2026-11-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-run-toeic-listening/spec.md`

**Note**: 本プランは `/speckit-plan` により非対話モードで生成。成果物は日本語。

## Summary

走りながら TOEIC Listening Part 2（自作英文＋合成音声）を聞き流し学習できる **インストール可能 PWA** を作る。セッション開始前に Service Worker が音声を Cache Storage へ事前キャッシュし走行中はオフライン再生、学習履歴・続き位置は **IndexedDB**、走行距離は **Geolocation API**（Haversine 合算）。走行中の A/B/C は **Web Speech API** の認識結果を制約語彙で事後フィルタし（SpeechGrammar は使わない）、失敗時とマイク拒否時は画面ボタンに落とす。サーバー・アカウント・UI フレームワークは初版に含めず、TypeScript + Vite + Vitest の最小依存で憲法のシンプルさ／テストしやすさを満たす。

## Technical Context

**Language/Version**: TypeScript 5.x（ES modules）

**Primary Dependencies**: Vite（ビルド・開発サーバー）のみを実行時／ビルド必須依存とする。UI フレームワーク・Workbox・IDB ラッパー・ルーターは採用しない。ブラウザ標準: Service Worker, Cache Storage, IndexedDB, Geolocation, HTMLAudioElement, Web Speech API（`SpeechRecognition` / `webkitSpeechRecognition`）, Web Audio（聞き取り開始の短い合図）, Web App Manifest

**Storage**: IndexedDB（セッション・進捗・解答。DB version 2 で `answers`）。音声は Cache Storage（`audio-v2`）。アプリシェルは `app-shell-v3`。教材メタは静的 JSON

**Testing**: Vitest（ドメイン／リポジトリ契約の単体テスト）。E2E フレームワークは初版必須にしない（quickstart 手動検証）

**Target Platform**: モバイルブラウザ（Chrome / Safari 等）。PWA としてホーム画面追加。`localhost` または HTTPS

**Project Type**: シングルページの静的 Web アプリ（PWA）。バックエンドなし

**Performance Goals**: 音声用意完了後 1 分以内に学習開始（SC-001）。主要操作 3 秒以内（SC-002）。結果・進捗表示 5〜10 秒以内（SC-003/005/008）

**Constraints**: 走行中オフライン再生必須。位置拒否でも学習可。ログインなし・端末内のみ。依存追加は標準 API で足りない場合のみ。ウェアラブル連携は対象外

**Scale/Scope**: 単一学習者・単一 Part 2 サンプルコンテンツ。画面 4（ホーム／セッション／結果／進捗）。問題数はデモ用の少数〜数十問規模

## Constitution Check

*GATE: Phase 0 前に合格。Phase 1 設計後に再確認。*

### I. シンプルさ

| Gate | Status | Evidence |
|------|--------|----------|
| 要求を満たす最も単純な形か | PASS | PWA + 標準 Web API。サーバー／フレームワークなし |
| 不要な抽象・依存・分岐がないか | PASS | SW・IDB・Geolocation は要求直結。Workbox/idb/React 不採用 |
| 複雑な実装を残す場合に理由があるか | N/A | Complexity Tracking 空 |

### II. テストしやすさ

| Gate | Status | Evidence |
|------|--------|----------|
| ロジックが小さな単位で入出力明示か | PASS | 距離合算・進捗導出・セッション遷移を `domain/` の純粋関数に分離 |
| 外部 I/O が境界に閉じているか | PASS | IDB / Geolocation / Cache は contracts 経由で注入可能 |
| 追加振る舞いに自動テストを添える設計か | PASS | Vitest でドメイン＋リポジトリ契約。UI/SW は quickstart |
| テスト専用分岐を本番に足さないか | PASS | ポート注入で代替 |
| テストが決定的か | PASS | GPS・時刻は引数／フェイクで固定可能 |

### 設計上の制約

| Gate | Status |
|------|--------|
| 依存は標準で足りないときのみ | PASS（Vite/Vitest/TypeScript のみ） |
| 公開 IF は必要操作だけ | PASS（contracts 参照） |
| エラーを握りつぶさない | PASS（ストレージ／キャッシュ契約で明示） |

**Phase 0 ゲート**: PASS → research へ  
**Phase 1 再評価**: PASS（data-model / contracts / quickstart は上記境界を維持。違反なし）

## Project Structure

### Documentation (this feature)

```text
specs/001-run-toeic-listening/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── content-manifest.schema.json
│   ├── storage-api.md
│   ├── audio-cache-api.md
│   ├── geolocation-distance-api.md
│   └── pwa-manifest.md
└── checklists/
    └── requirements.md
```

### Source Code (repository root)

```text
public/
├── manifest.webmanifest
├── icons/
└── audio/                    # Part 2 サンプル音声
    └── part2/

src/
├── main.ts                   # 起動・SW 登録
├── app/
│   ├── views/                # home / session / result / progress
│   └── ui.ts                 # 画面切替（ルーターライブラリなし）
├── domain/
│   ├── distance.ts           # Haversine / 合算（純粋）
│   ├── progress.ts           # 累計・続き位置（純粋）
│   └── session.ts            # 状態遷移（純粋）
├── speech/
│   ├── map-choice.ts         # 発話 → A/B/C（純粋）
│   ├── decide.ts             # 信頼度・再試行判定（純粋）
│   ├── collect.ts            # 注入した認識器で聞き取る
│   ├── recognizer.ts         # Web Speech 境界
│   └── cue.ts                # 聞き取り開始のビープ
├── storage/
│   └── idb.ts                # IndexedDB リポジトリ実装
├── audio/
│   ├── player.ts             # HTMLAudioElement ラッパ
│   └── cache.ts              # ensureCached / isCached
├── geo/
│   └── tracker.ts            # watchPosition 境界
├── content/
│   └── load.ts               # マニフェスト読込
└── sw.ts                     # Service Worker（または public/sw.js）

content/
└── part2-sample.json         # 学習コンテンツマニフェスト（配置は実装時に public 配下でも可）

tests/
├── unit/
│   ├── distance.test.ts
│   ├── progress.test.ts
│   └── session.test.ts
└── contract/
    └── storage.memory.test.ts
```

**Structure Decision**: 単一フロントエンド PWA。`domain/` に純粋ロジック、`storage` / `audio` / `geo` に I/O 境界を置き、憲法のテストしやすさを構造で保証する。モノレポや別バックエンドは作らない。

## Complexity Tracking

> 憲法違反の正当化が必要な場合のみ記入。初版は該当なし。

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

---

## Phase 0: Research

完了。詳細は [research.md](./research.md)。

主要決定:
1. PWA（手書き Manifest + SW）
2. TypeScript + Vite、UI フレームワークなし
3. 音声は Cache Storage 事前キャッシュ + `HTMLAudioElement`
4. 履歴は IndexedDB（ラッパーライブラリなし）
5. 距離は Geolocation + Haversine 純粋関数
6. テストは Vitest 中心
7. 解答音声は Web Speech の事後フィルタ。文法リストには依存しない。認識器は注入し、写像は純粋関数でテストする

## Phase 1: Design & Contracts

完了。

| Artifact | Path |
|----------|------|
| データモデル | [data-model.md](./data-model.md) |
| コンテンツ契約 | [contracts/content-manifest.schema.json](./contracts/content-manifest.schema.json) |
| ストレージ契約 | [contracts/storage-api.md](./contracts/storage-api.md) |
| 音声キャッシュ契約 | [contracts/audio-cache-api.md](./contracts/audio-cache-api.md) |
| 距離計測契約 | [contracts/geolocation-distance-api.md](./contracts/geolocation-distance-api.md) |
| PWA 契約 | [contracts/pwa-manifest.md](./contracts/pwa-manifest.md) |
| 検証ガイド | [quickstart.md](./quickstart.md) |
| 音声解答契約 | [contracts/speech-answer-api.md](./contracts/speech-answer-api.md) |

**次ステップ**: `/speckit-tasks` で `tasks.md` を生成（本コマンドの範囲外）。
