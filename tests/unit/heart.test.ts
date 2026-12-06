import { describe, expect, it } from "vitest";
import { parseHeartRate } from "../../src/heart/parse";
import {
  DEFAULT_AGE,
  HRMAX_SIGMA_FRACTION,
  defaultTargetBpm,
  fitScore,
  hrMaxFromAge,
  resolveHrMax,
} from "../../src/heart/score";
import { smoothHeartRate } from "../../src/heart/smooth";
import { chooseFitTarget } from "../../src/heart/personalize";
import { accuracyByBand, timeInZones, zoneForBpm } from "../../src/heart/zones";
import { fitCuePhrase } from "../../src/heart/cue";

describe("parseHeartRate", () => {
  it("reads an 8-bit measurement", () => {
    expect(parseHeartRate(new Uint8Array([0x00, 72]))).toBe(72);
  });

  it("reads a 16-bit measurement and ignores energy and RR bytes after it", () => {
    // bit 0 set => uint16, bit 3 energy, bit 4 RR. Value 300 = 0x012C LE.
    const flags = 0x01 | 0x08 | 0x10;
    expect(parseHeartRate(new Uint8Array([flags, 0x2c, 0x01, 0x00, 0x10, 0x00, 0x04]))).toBe(300);
  });

  it("rejects a truncated or zero reading", () => {
    expect(parseHeartRate(new Uint8Array([]))).toBeNull();
    expect(parseHeartRate(new Uint8Array([0x01, 0x2c]))).toBeNull();
    expect(parseHeartRate(new Uint8Array([0x00, 0]))).toBeNull();
  });
});

describe("fit score curve", () => {
  const hrMax = hrMaxFromAge(DEFAULT_AGE);

  it("uses 220 minus age, and an optional override", () => {
    expect(hrMax).toBe(176);
    expect(resolveHrMax(44, null)).toBe(176);
    expect(resolveHrMax(44, 190)).toBe(190);
    expect(resolveHrMax(44, 10)).toBe(176);
  });

  it("is 100 at 60% of HRmax and about 50 at ±15% of HRmax", () => {
    const target = defaultTargetBpm(hrMax);
    expect(target).toBeCloseTo(hrMax * 0.6);
    expect(fitScore(target, target, hrMax)).toBe(100);
    const delta = 0.15 * hrMax;
    expect(fitScore(target + delta, target, hrMax)).toBe(50);
    expect(fitScore(target - delta, target, hrMax)).toBe(50);
    expect(HRMAX_SIGMA_FRACTION).toBeCloseTo(0.15 / Math.sqrt(2 * Math.LN2));
  });
});

describe("smoothHeartRate", () => {
  it("averages only the last 10 seconds", () => {
    const samples = [
      { atMs: 0, bpm: 100 },
      { atMs: 1_000, bpm: 140 },
      { atMs: 10_000, bpm: 160 },
    ];
    expect(smoothHeartRate(samples, 10_001)).toBeCloseTo(150);
    expect(smoothHeartRate(samples, 20_500)).toBeNull();
  });
});

describe("chooseFitTarget", () => {
  const hrMax = 176;

  it("keeps the default guide until 30 graded answers", () => {
    const few = Array.from({ length: 29 }, () => ({
      bpm: 130,
      correct: true,
      responseTimeMs: 1000,
    }));
    const target = chooseFitTarget(hrMax, few);
    expect(target.source).toBe("default");
    expect(target.targetBpm).toBeCloseTo(hrMax * 0.6);
    expect(target.sampleCount).toBe(29);
  });

  it("moves the peak to the more accurate, then faster, heart-rate bin", () => {
    const slowAccurate = Array.from({ length: 15 }, () => ({
      bpm: 102,
      correct: true,
      responseTimeMs: 4000,
    }));
    const fastAccurate = Array.from({ length: 15 }, () => ({
      bpm: 128,
      correct: true,
      responseTimeMs: 1500,
    }));
    const misses = Array.from({ length: 10 }, () => ({
      bpm: 160,
      correct: false,
      responseTimeMs: 1000,
    }));
    const target = chooseFitTarget(hrMax, [...slowAccurate, ...fastAccurate, ...misses]);
    expect(target.source).toBe("personal");
    expect(target.targetBpm).toBeCloseTo(128);
    expect(target.sampleCount).toBe(40);
  });
});

describe("zones and cues", () => {
  it("splits a session into zones and heart-rate bands", () => {
    expect(zoneForBpm(80, 176)).toBe("easy");
    expect(zoneForBpm(110, 176)).toBe("learn");
    const zones = timeInZones(
      [
        { atMs: 0, bpm: 110 },
        { atMs: 10_000, bpm: 140 },
        { atMs: 16_000, bpm: 140 },
      ],
      176,
    );
    expect(zones.learn).toBe(10_000);
    expect(zones.high).toBe(6_000);
    const bands = accuracyByBand([
      { bpm: 105, correct: true },
      { bpm: 108, correct: false },
      { bpm: 130, correct: true },
    ]);
    expect(bands).toEqual([
      { fromBpm: 100, count: 2, correct: 1, accuracy: 0.5 },
      { fromBpm: 130, count: 1, correct: 1, accuracy: 1 },
    ]);
  });

  it("asks the runner to slow down or speed up only when the score is low", () => {
    expect(fitCuePhrase(82, 110, 106)).toBe("スコア82、いいペースです");
    expect(fitCuePhrase(45, 150, 106)).toBe("少しペースを落とすと覚えやすくなります");
    expect(fitCuePhrase(45, 90, 106)).toBe("もう少しペースを上げてもOKです");
  });
});
