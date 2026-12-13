import { describe, expect, it } from "vitest";
import {
  createWakeLock,
  type WakeLockDocument,
  type WakeLockNavigator,
  type WakeLockSentinelLike,
} from "../../src/screen/wake-lock";
import { loadWakeLockEnabled, saveWakeLockEnabled } from "../../src/screen/settings";

function fakeSentinel() {
  const listeners: (() => void)[] = [];
  const sentinel = {
    released: false,
    async release() {
      sentinel.released = true;
    },
    addEventListener(_type: "release", listener: () => void) {
      listeners.push(listener);
    },
    /** What the browser does when it takes the lock back. */
    systemRelease() {
      sentinel.released = true;
      for (const listener of listeners) listener();
    },
  };
  return sentinel satisfies WakeLockSentinelLike & Record<string, unknown>;
}

function fakeEnv(options: { reject?: boolean | (() => boolean); supported?: boolean } = {}) {
  const sentinels: ReturnType<typeof fakeSentinel>[] = [];
  const requests: string[] = [];
  const handlers = new Set<() => void>();
  let reject = options.reject ?? false;
  const nav: WakeLockNavigator =
    options.supported === false
      ? {}
      : {
          wakeLock: {
            async request(type) {
              requests.push(type);
              if (typeof reject === "function" ? reject() : reject) {
                throw new DOMException("not allowed", "NotAllowedError");
              }
              const sentinel = fakeSentinel();
              sentinels.push(sentinel);
              return sentinel;
            },
          },
        };
  const doc = {
    visibilityState: "visible",
    addEventListener(_type: "visibilitychange", fn: () => void) {
      handlers.add(fn);
    },
    removeEventListener(_type: "visibilitychange", fn: () => void) {
      handlers.delete(fn);
    },
  } satisfies WakeLockDocument;
  const setVisibility = (state: "visible" | "hidden") => {
    doc.visibilityState = state;
    for (const fn of [...handlers]) fn();
  };
  return {
    nav,
    doc: doc as WakeLockDocument,
    sentinels,
    requests,
    handlers,
    setVisibility,
    setReject: (value: boolean) => {
      reject = value;
    },
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("wake lock", () => {
  it("asks for a screen lock when a session starts", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    expect(wake.supported).toBe(true);
    await wake.setActive(true);
    expect(env.requests).toEqual(["screen"]);
    expect(wake.isHeld()).toBe(true);
  });

  it("does not ask twice while it already holds the lock", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    await wake.setActive(true);
    await wake.setActive(true);
    expect(env.requests).toHaveLength(1);
  });

  it("does not ask twice for two calls made together", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    await Promise.all([wake.setActive(true), wake.setActive(true)]);
    expect(env.requests).toHaveLength(1);
    expect(env.sentinels).toHaveLength(1);
  });

  it("releases the lock when the session pauses or ends", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    await wake.setActive(true);
    await wake.setActive(false);
    expect(env.sentinels[0]!.released).toBe(true);
    expect(wake.isHeld()).toBe(false);
    await wake.setActive(true);
    expect(env.sentinels).toHaveLength(2);
    expect(wake.isHeld()).toBe(true);
  });

  it("asks again when the page comes back after the browser took the lock", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    await wake.setActive(true);
    env.setVisibility("hidden");
    env.sentinels[0]!.systemRelease();
    expect(wake.isHeld()).toBe(false);
    env.setVisibility("visible");
    await tick();
    expect(env.requests).toHaveLength(2);
    expect(wake.isHeld()).toBe(true);
  });

  it("does not ask for a lock while the page is hidden", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    env.setVisibility("hidden");
    await wake.setActive(true);
    expect(env.requests).toHaveLength(0);
    env.setVisibility("visible");
    await tick();
    expect(env.requests).toHaveLength(1);
  });

  it("does not take the lock back after the session ended", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    await wake.setActive(true);
    await wake.setActive(false);
    env.setVisibility("hidden");
    env.setVisibility("visible");
    await tick();
    expect(env.requests).toHaveLength(1);
    expect(wake.isHeld()).toBe(false);
  });

  it("lets go of a lock that arrives after the session already ended", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    const starting = wake.setActive(true);
    await wake.setActive(false);
    await starting;
    expect(wake.isHeld()).toBe(false);
    expect(env.sentinels[0]!.released).toBe(true);
  });

  it("does nothing and does not throw when the browser has no Wake Lock", async () => {
    const env = fakeEnv({ supported: false });
    const wake = createWakeLock(env.nav, env.doc);
    expect(wake.supported).toBe(false);
    await expect(wake.setActive(true)).resolves.toBeUndefined();
    await expect(wake.setActive(false)).resolves.toBeUndefined();
    expect(wake.isHeld()).toBe(false);
  });

  it("does nothing without a navigator or document", async () => {
    const wake = createWakeLock(undefined, undefined);
    await expect(wake.setActive(true)).resolves.toBeUndefined();
    expect(wake.supported).toBe(false);
    wake.dispose();
  });

  it("swallows a refusal and tries again on the next chance", async () => {
    const env = fakeEnv({ reject: true });
    const wake = createWakeLock(env.nav, env.doc);
    await expect(wake.setActive(true)).resolves.toBeUndefined();
    expect(wake.isHeld()).toBe(false);
    env.setReject(false);
    env.setVisibility("hidden");
    env.setVisibility("visible");
    await tick();
    expect(wake.isHeld()).toBe(true);
  });

  it("stops listening and releases on dispose", async () => {
    const env = fakeEnv();
    const wake = createWakeLock(env.nav, env.doc);
    await wake.setActive(true);
    wake.dispose();
    await tick();
    expect(env.sentinels[0]!.released).toBe(true);
    expect(env.handlers.size).toBe(0);
    expect(wake.isHeld()).toBe(false);
  });
});

describe("wake lock setting", () => {
  function memory(): Storage {
    const data = new Map<string, string>();
    return {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (key) => data.get(key) ?? null,
      key: (index) => [...data.keys()][index] ?? null,
      removeItem: (key) => void data.delete(key),
      setItem: (key, value) => void data.set(key, String(value)),
    };
  }

  it("is on until the runner turns it off", () => {
    const storage = memory();
    expect(loadWakeLockEnabled(storage)).toBe(true);
    saveWakeLockEnabled(false, storage);
    expect(loadWakeLockEnabled(storage)).toBe(false);
    saveWakeLockEnabled(true, storage);
    expect(loadWakeLockEnabled(storage)).toBe(true);
  });
});
