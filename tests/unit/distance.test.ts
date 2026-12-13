import { describe, expect, it } from "vitest";
import {
  accumulateDistance,
  formatDistance,
  haversineMeters,
  type GeoPoint,
} from "../../src/distance/distance";
import { createDistanceTracker, describeTracker } from "../../src/distance/tracker";
import { loadGpsEnabled, saveGpsEnabled } from "../../src/distance/settings";

const T0 = Date.UTC(2026, 11, 13, 0, 0, 0);

/** About 111.2 m per 0.001 degree of latitude. */
function point(latOffset: number, seconds: number, accuracy = 5, lon = 136.65): GeoPoint {
  return {
    latitude: 36.56 + latOffset,
    longitude: lon,
    accuracyMeters: accuracy,
    recordedAt: T0 + seconds * 1000,
  };
}

describe("haversineMeters", () => {
  it("matches known distances", () => {
    // One degree of latitude is about 111.19 km.
    const d = haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 });
    expect(d).toBeGreaterThan(111_100);
    expect(d).toBeLessThan(111_300);
    // Tokyo Station to Kanazawa Station is about 297 km as the crow flies.
    const tokyoToKanazawa = haversineMeters(
      { latitude: 35.6812, longitude: 139.7671 },
      { latitude: 36.5780, longitude: 136.6486 },
    );
    expect(tokyoToKanazawa / 1000).toBeGreaterThan(295);
    expect(tokyoToKanazawa / 1000).toBeLessThan(299);
    expect(haversineMeters({ latitude: 10, longitude: 20 }, { latitude: 10, longitude: 20 })).toBe(0);
  });
});

describe("accumulateDistance", () => {
  it("sums a clean track as measured", () => {
    // 3 steps of ~111 m, 30 s apart (3.7 m/s).
    const result = accumulateDistance([
      point(0, 0),
      point(0.001, 30),
      point(0.002, 60),
      point(0.003, 90),
    ]);
    expect(result.status).toBe("measured");
    expect(result.meters).toBeGreaterThan(330);
    expect(result.meters).toBeLessThan(337);
  });

  it("drops a bad accuracy reading without breaking the total", () => {
    const result = accumulateDistance([
      point(0, 0),
      point(0.0005, 15, 120), // poor fix, far off the route
      point(0.001, 30),
    ]);
    expect(result.status).toBe("partial");
    expect(result.meters).toBeGreaterThan(110);
    expect(result.meters).toBeLessThan(113);
  });

  it("drops an impossible jump", () => {
    const result = accumulateDistance([
      point(0, 0),
      point(0.1, 10), // 11 km in 10 s
      point(0.001, 30),
    ]);
    expect(result.status).toBe("partial");
    expect(result.meters).toBeGreaterThan(110);
    expect(result.meters).toBeLessThan(113);
  });

  it("ignores standing-still jitter", () => {
    const result = accumulateDistance([
      point(0, 0),
      point(0.00001, 5),
      point(-0.00001, 10),
      point(0.00002, 15),
    ]);
    expect(result).toEqual({ meters: 0, status: "measured" });
  });

  it("is unmeasured for an empty track, a single point, or only bad readings", () => {
    expect(accumulateDistance([])).toEqual({ meters: null, status: "unavailable" });
    expect(accumulateDistance([point(0, 0)])).toEqual({ meters: null, status: "unavailable" });
    expect(accumulateDistance([point(0, 0, 200), point(0.001, 30, 90)])).toEqual({
      meters: null,
      status: "unavailable",
    });
  });
});

describe("formatDistance", () => {
  it("uses meters under 1 km and km above", () => {
    expect(formatDistance(842.4)).toBe("842 m");
    expect(formatDistance(1234)).toBe("1.23 km");
  });
});

type Success = (position: GeolocationPosition) => void;
type Failure = (error: GeolocationPositionError) => void;

function fakeGeolocation() {
  let success: Success | null = null;
  let failure: Failure | null = null;
  const cleared: number[] = [];
  return {
    api: {
      watchPosition(ok: Success, fail?: Failure | null) {
        success = ok;
        failure = fail ?? null;
        return 7;
      },
      clearWatch(id: number) {
        cleared.push(id);
      },
    } as Pick<Geolocation, "watchPosition" | "clearWatch">,
    emit(p: GeoPoint) {
      success?.({
        coords: { latitude: p.latitude, longitude: p.longitude, accuracy: p.accuracyMeters },
        timestamp: p.recordedAt,
      } as unknown as GeolocationPosition);
    },
    fail(code: number) {
      failure?.({ code } as GeolocationPositionError);
    },
    cleared,
  };
}

describe("distance tracker", () => {
  it("accumulates readings and stops the watch", () => {
    const geo = fakeGeolocation();
    const tracker = createDistanceTracker(geo.api);
    let changes = 0;
    tracker.onChange(() => (changes += 1));
    tracker.start();
    expect(tracker.getState()).toBe("waiting");
    geo.emit(point(0, 0));
    geo.emit(point(0.001, 30));
    expect(tracker.getState()).toBe("tracking");
    expect(tracker.getResult().meters).toBeGreaterThan(110);
    expect(changes).toBe(2);
    tracker.stop();
    expect(geo.cleared).toEqual([7]);
  });

  it("reports denied permission without throwing and keeps the distance unmeasured", () => {
    const geo = fakeGeolocation();
    const tracker = createDistanceTracker(geo.api);
    tracker.start();
    expect(() => geo.fail(1)).not.toThrow();
    expect(tracker.getState()).toBe("denied");
    expect(tracker.getResult()).toEqual({ meters: null, status: "unavailable" });
    expect(describeTracker("denied", tracker.getResult(), "")).toContain("学習はそのまま");
  });

  it("survives a timeout and a missing API", () => {
    const geo = fakeGeolocation();
    const tracker = createDistanceTracker(geo.api);
    tracker.start();
    geo.fail(3);
    expect(tracker.getState()).toBe("waiting");

    const none = createDistanceTracker(null);
    none.start();
    expect(none.getState()).toBe("unavailable");
    expect(none.getResult().meters).toBeNull();
  });

  it("starts a fresh track each time", () => {
    const geo = fakeGeolocation();
    const tracker = createDistanceTracker(geo.api);
    tracker.start();
    geo.emit(point(0, 0));
    geo.emit(point(0.001, 30));
    tracker.start();
    expect(tracker.getResult().meters).toBeNull();
  });
});

describe("gps setting", () => {
  it("defaults to on and remembers an off switch", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    } as unknown as Storage;
    expect(loadGpsEnabled(storage)).toBe(true);
    saveGpsEnabled(false, storage);
    expect(loadGpsEnabled(storage)).toBe(false);
    saveGpsEnabled(true, storage);
    expect(loadGpsEnabled(storage)).toBe(true);
  });
});
