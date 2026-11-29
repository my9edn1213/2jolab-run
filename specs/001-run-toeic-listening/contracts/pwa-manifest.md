# Contract: PWA マニフェスト／インストール

スマホのホーム画面に追加可能な PWA としての公開契約。

## Web App Manifest（必須フィールド）

| Field | Value / Rule |
|-------|----------------|
| `name` | アプリ表示名（例: 2jolab Run / 走りながら TOEIC） |
| `short_name` | ホーム画面向け短縮名 |
| `start_url` | `/` またはアプリ入口 |
| `display` | `standalone`（または `minimal-ui`） |
| `background_color` | スプラッシュ相当 |
| `theme_color` | ブラウザ UI 色 |
| `icons` | 192px と 512px 以上を含む PNG（目安） |

ファイル配置: `public/manifest.webmanifest`（または同等）を HTML から `rel="manifest"` で参照。

## Service Worker

| Requirement | Detail |
|-------------|--------|
| 登録 | エントリで `navigator.serviceWorker.register(...)` |
| スコープ | アプリ原点をカバー |
| オフライン | アプリシェルをキャッシュし、再訪・オフライン起動を可能に |
| 音声 | [audio-cache-api.md](./audio-cache-api.md) に従う |

## インストール検証（手動）

1. HTTPS または `localhost` で開く。
2. 対応モバイルブラウザで「ホーム画面に追加」が可能。
3. 追加後、スタンドアロン相当で起動する。
4. オンラインで音声を事前キャッシュ後、機内モードでも再生できる。
