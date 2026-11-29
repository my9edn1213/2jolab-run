# Research: 走りながらTOEICリスニング学習

**Feature**: `001-run-toeic-listening`  
**Date**: 2026-11-29  
**Mode**: 非対話（ユーザー指定の技術方針を採用）

## 調査目的

仕様（PWA・オフライン音声・端末内履歴・GPS距離）と憲法（シンプルさ・テストしやすさ・最小依存）を同時に満たす技術選定を確定する。

---

## R1. アプリ形態（PWA）

**Decision**: インストール可能な Web アプリ（PWA）。`manifest.webmanifest` と Service Worker を自前で実装する。

**Rationale**:
- 仕様は「スマートフォン向け Web アプリ」「ホーム画面に追加」を要求する。
- ネイティブアプリや Capacitor 等は依存・配布が増え、憲法のシンプルさに反する。
- Web App Manifest + SW はブラウザ標準で足りる。

**Alternatives considered**:
- ネイティブ（Swift/Kotlin）: 二重実装・ストア配布が過剰。
- Capacitor / Cordova: ネイティブブリッジ依存が増える。初版不要。
- `vite-plugin-pwa` 等の生成プラグイン: 便利だが設定と抽象が増える。初版は手書き SW で十分。

---

## R2. ビルド／言語

**Decision**: TypeScript + Vite。UI フレームワークは使わない（Vanilla DOM）。

**Rationale**:
- TypeScript は入出力の型を明示でき、憲法の「テストしやすさ」に寄与する。
- Vite は静的アセット（音声・マニフェスト）の配信と開発サーバーを最小構成で賄う。
- React/Vue/Svelte は画面数が少ない初版（セッション／結果／進捗）には過剰。

**Alternatives considered**:
- 素の HTML/JS（ビルドなし）: 可能だがモジュール分割とテスト実行が弱くなる。
- Next.js / SPA フレームワーク: SSR・ルーティング抽象が不要。
- bun / parcel: Vite で十分。追加比較の価値が低い。

---

## R3. オフライン音声（Service Worker キャッシュ）

**Decision**: Service Worker の Cache Storage で、セッション開始前に必要な音声 URL を事前キャッシュする。再生は `HTMLAudioElement`（通常の音声出力）。

**Rationale**:
- 仕様 FR-013 / SC-007: 開始前に端末へ用意し、走行中はオフライン再生。
- Cache Storage は SW 標準。追加ライブラリ不要。
- 骨伝導イヤホンは端末 Bluetooth 出力で足りる（専用 SDK 不要）。

**運用方針**:
1. コンテンツマニフェストから当該セッション分の音声 URL 一覧を得る。
2. 開始前に `caches.open` + `cache.addAll`（または逐次 add）で用意完了を待つ。
3. 未完了なら開始をブロックし、用意完了を促す。
4. 走行中はネットワークに依存しない。

**Alternatives considered**:
- IndexedDB に ArrayBuffer 保存: 再生パイプラインが複雑。Cache API の方が音声 URL と相性が良い。
- ストリーミングのみ: 仕様が明示的に拒否。
- Workbox: 依存増。手書き SW でキャッシュ戦略は単純（precaching のみ）。

---

## R4. 学習履歴ストレージ

**Decision**: IndexedDB（ブラウザ標準）。薄いリポジトリ層で CRUD を隔離する。ライブラリ（idb 等）は使わない。

**Rationale**:
- 仕様: ログインなし・端末内保持。
- localStorage は容量・構造化クエリが弱い（セッション一覧・累計集計向きでない）。
- 標準 IDB で足りる。ラッパーライブラリは憲法の「標準で足りるなら依存追加禁止」に抵触しうる。

**テスト方針**: リポジトリは `IDBFactory` 相当を注入可能な境界にし、単体テストではメモリ実装または fake を使う。

**Alternatives considered**:
- localStorage: 単純だが一覧・集計・将来拡張で破綻しやすい。
- `idb` パッケージ: DX は良いが必須ではない。
- サーバー DB: 初版スコープ外（同期なし）。

---

## R5. 走行距離（Geolocation）

**Decision**: `navigator.geolocation.watchPosition` で座標列を取得し、連続点間の距離（Haversine）を合算する。純粋関数として `domain/` に置き、GPS 取得は境界に閉じ込める。

**Rationale**:
- 仕様 Clarification: 初版はスマホ GPS。ウェアラブルは将来。
- Geolocation API は標準。追加 SDK 不要。
- 距離計算を純粋関数にすると決定的テストが可能（憲法 II）。

**方針詳細**:
- 位置拒否時: 距離は `null`（未計測）。音声学習は継続（FR-007）。
- 一時欠測: 欠測区間は加算せず、取得できた区間のみ合算。UI で未計測／部分計測を区別可能にする。
- 精度フィルタ: 明らかに悪い `accuracy` の点は捨てる（閾値は実装時に定数化。テスト可能）。

**Alternatives considered**:
- 手動距離入力: 仕様で初版必須としない。
- 歩数・加速度推定: 精度・複雑さの割に要求外。
- Gadgetbridge: 将来対応。

---

## R6. 学習コンテンツ形式

**Decision**: 静的 JSON マニフェスト + 静的音声ファイル（`public/audio/`）。初版は Part 2 サンプルのみ。英文テキストはマニフェストに含める。

**Rationale**:
- 自作英文＋合成音声はビルド成果物としてリポジトリ／`public` に置く。
- CMS・バックエンドは不要（シンプルさ）。
- セッション後復習（FR-014）にテキストが必要なので、音声とテキストを同一問題 ID で紐づける。

**Alternatives considered**:
- 実行時 TTS: オフライン事前キャッシュと品質制御が難しい。
- リモート API 配信: オフライン前提と初版範囲に対して過剰。

---

## R7. テスト戦略

**Decision**: Vitest でドメインロジック（距離合算、進捗集計、セッション状態遷移、キャッシュ準備判定）を単体テスト。UI／SW は最小限の契約テストまたは手動 quickstart 検証。

**Rationale**:
- Vite と同系統で設定が最小。
- Playwright 等の E2E は初版必須にしない（依存増）。quickstart で主要シナリオを人手確認。
- 憲法: 観測できる結果を検証。GPS・IDB・SW は境界でモック／注入。

**Alternatives considered**:
- Jest: Vite との二重設定が無駄。
- 初版から E2E 必須: セットアップコストが大きく、シンプルさに反する。

---

## R8. ルーティング／画面構成

**Decision**: 小さなクライアント側画面切替（ハッシュまたは単純な view state）。ルーターライブラリは使わない。

**Screens**:
1. ホーム／セッション開始（キャッシュ準備状態を含む）
2. 走行中セッション（大ボタン: 再生／一時停止／A／B／C／スキップ／終了）。自由な「次へ」は置かない
3. 結果（聞いた問題数、保存した解答、距離プレースホルダ）。英文テキスト復習は US4
4. 進捗（累計・続き具合。US3）

**Alternatives considered**:
- React Router 等: フレームワーク非採用に伴い不要。

---

## R9. 走行中の A/B/C 音声解答

**Decision**: Chrome の Web Speech API（`SpeechRecognition` / `webkitSpeechRecognition`）で問題音声の終了後に 1 回ずつ聞き取る。`SpeechGrammar` は設定しない。認識テキスト全体を制約語彙へ写像する純粋関数で A/B/C を決める。語彙は A/B/C、エー/ビー/シーとその一般的な読み、alpha/bravo/charlie、one/two/three、1/2/3。発話全体が 1 トークンに一致するときだけ採用する。「see」「be」「こんにちは」は不一致。報告された信頼度が正の数で閾値未満なら聞き直す。信頼度 0（未報告。Android Chrome でよくある）は語彙一致なら採用する。失敗は 3 回で画面ボタンへ誘導する。大きな A/B/C とスキップは常時表示。マイク拒否でもボタンで進める。セッション画面に、音声が Google に送られる場合がある旨を出す。採用した解答だけを IndexedDB `answers`（DB version 2）へ保存し、結果画面に出す。

**Rationale**:
- 走行中は短い決まった語だけを言わせたい。文法オブジェクトは Chrome で実質使えないため、事後フィルタの方がテストでき、誤認識を明示的に落とせる。
- 写像と再試行判定を純粋関数にし、認識器を注入すればマイクなしで単体テストできる（憲法 II）。
- オープンイヤーでも分かるよう、聞き取り開始はビープと画面の点滅の両方にする。
- 自動で次の問題へ進むのは有効な解答かスキップのあとだけにし、聞き流しだけの誤進行を避ける。スキップが聞き流しの逃げ道になる。

**Alternatives considered**:
- `SpeechGrammar` / `SpeechGrammarList`: 対応ブラウザが少なく、制約を保証できない。
- 発話中の部分一致（文中の "a" を拾う）: 「see」「be」や普通の英文を誤って選択肢にする。
- 音声認識が必須: マイク拒否や iOS Safari でセッションが成立しなくなる。
- 正誤判定や英文全文の音声入力: US4 と教材の正答データを広げる。今回の範囲外。

---

## 未解決事項

なし。ユーザー指定（PWA / SW 音声キャッシュ / IndexedDB / Geolocation / 最小依存）と、合意済みの制約語彙音声解答により、Technical Context の NEEDS CLARIFICATION は解消している。
