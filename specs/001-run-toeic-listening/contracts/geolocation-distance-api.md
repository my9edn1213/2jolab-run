# Contract: 距離計測 API

Geolocation から得た座標列を距離（メートル）に変換する境界。GPS I/O と純粋計算を分離する。

## Types

```ts
interface GeoPoint {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  recordedAt: number; // epoch ms
}

type DistanceStatus = "measured" | "partial" | "unavailable";

interface DistanceResult {
  meters: number | null;
  status: DistanceStatus;
}
```

## DistanceTracker（I/O 境界）

| Method | Input | Output | Notes |
|--------|-------|--------|-------|
| `start()` | — | `Promise<void>` \| `void` | `watchPosition` 開始。権限拒否は throw または status 反映 |
| `stop()` | — | `void` | 監視解除 |
| `getResult()` | — | `DistanceResult` | 現時点の合算 |

**権限拒否**: トラッカーを開始しない／即 `status: "unavailable"`, `meters: null`。音声セッションは継続可能でなければならない。

## Domain functions（純粋・必須テスト）

| Function | Input | Output |
|----------|-------|--------|
| `haversineMeters(a, b)` | 2 points (lat/lon) | `number` |
| `accumulateDistance(points, options)` | `GeoPoint[]`, 精度閾値等 | `DistanceResult` |

**Rules（初版）**:
1. 連続する有効点間のみ加算する。
2. `accuracyMeters` が閾値超過の点はスキップする。
3. 有効点が 2 未満なら `meters: null`, `status: "unavailable"`。
4. 一部区間のみ有効なら `status: "partial"` と合算メートル。
5. 全区間良好なら `status: "measured"`。

## テスト観点

- 既知座標ペアで Haversine が許容誤差内。
- 精度の悪い点を挟んでも合算が壊れない。
- 空配列・1 点のみ → unavailable。
