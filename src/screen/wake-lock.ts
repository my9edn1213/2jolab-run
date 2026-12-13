/** The parts of a WakeLockSentinel this module uses. */
export interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
}

export interface WakeLockApi {
  request(type: "screen"): Promise<WakeLockSentinelLike>;
}

export interface WakeLockNavigator {
  wakeLock?: WakeLockApi;
}

export interface WakeLockDocument {
  readonly visibilityState: string;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

export interface WakeLockController {
  /** Whether this browser has the Screen Wake Lock API at all. */
  readonly supported: boolean;
  /** Ask for the lock (true) or let it go (false). Never throws. */
  setActive(active: boolean): Promise<void>;
  /** True while the screen is being held awake. */
  isHeld(): boolean;
  /** Release the lock and stop listening. */
  dispose(): void;
}

/**
 * Keeps the screen awake while a session runs. The browser drops the lock when the page is
 * hidden, so it is asked for again when the page comes back. If the browser has no Wake Lock
 * or says no, nothing happens: playback and GPS never wait on it.
 */
export function createWakeLock(
  nav: WakeLockNavigator | undefined = typeof navigator === "undefined" ? undefined : (navigator as WakeLockNavigator),
  doc: WakeLockDocument | undefined = typeof document === "undefined" ? undefined : document,
): WakeLockController {
  const api = nav?.wakeLock;
  let wanted = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let pending: Promise<void> | null = null;

  async function requestOnce(): Promise<void> {
    if (!api) return;
    try {
      const next = await api.request("screen");
      if (!wanted) {
        await next.release().catch(() => {});
        return;
      }
      sentinel = next;
      next.addEventListener("release", () => {
        if (sentinel === next) sentinel = null;
      });
    } catch {
      // Refused (battery saver, hidden page) or unsupported. The session carries on.
    }
  }

  async function acquire(): Promise<void> {
    if (!api || !wanted || sentinel) return;
    if (pending) return pending;
    if (doc && doc.visibilityState === "hidden") return;
    const run = requestOnce();
    pending = run;
    try {
      await run;
    } finally {
      if (pending === run) pending = null;
    }
  }

  async function drop(): Promise<void> {
    const held = sentinel;
    sentinel = null;
    if (!held) return;
    try {
      await held.release();
    } catch {
      // Already released by the browser.
    }
  }

  const onVisible = () => {
    if (doc?.visibilityState === "visible" && wanted && !sentinel) void acquire();
  };
  doc?.addEventListener("visibilitychange", onVisible);

  return {
    supported: Boolean(api),
    async setActive(active) {
      wanted = active;
      if (active) await acquire();
      else await drop();
    },
    isHeld: () => sentinel !== null,
    dispose() {
      wanted = false;
      doc?.removeEventListener("visibilitychange", onVisible);
      void drop();
    },
  };
}
