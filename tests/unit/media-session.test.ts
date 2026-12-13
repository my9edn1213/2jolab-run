import { describe, expect, it, vi } from "vitest";
import {
  MEDIA_CONTROL_ACTIONS,
  createMediaControls,
  describeQuestionMedia,
  type MediaControlAction,
  type MediaSessionLike,
} from "../../src/audio/media-session";

function fakeSession() {
  const handlers = new Map<MediaControlAction, (() => void) | null>();
  const session: MediaSessionLike & { handlers: typeof handlers } = {
    metadata: null,
    playbackState: "none",
    handlers,
    setActionHandler(action, handler) {
      handlers.set(action, handler);
    },
  };
  return session;
}

function handlerSpies() {
  return { play: vi.fn(), pause: vi.fn(), nexttrack: vi.fn(), previoustrack: vi.fn() };
}

const info = describeQuestionMedia({ promptLabel: "Q26", packTitle: "Meetings & Schedule", review: false, artworkBase: "/2jolab-run/" });

describe("earphone controls (Media Session)", () => {
  it("registers play, pause, next and previous and routes each to the session", () => {
    const session = fakeSession();
    const controls = createMediaControls({ mediaSession: session });
    const spies = handlerSpies();
    expect(controls.supported).toBe(true);
    controls.activate(spies);
    expect([...session.handlers.keys()].sort()).toEqual([...MEDIA_CONTROL_ACTIONS].sort());
    session.handlers.get("play")!();
    session.handlers.get("pause")!();
    session.handlers.get("nexttrack")!();
    session.handlers.get("previoustrack")!();
    expect(spies.play).toHaveBeenCalledTimes(1);
    expect(spies.pause).toHaveBeenCalledTimes(1);
    expect(spies.nexttrack).toHaveBeenCalledTimes(1);
    expect(spies.previoustrack).toHaveBeenCalledTimes(1);
    expect(controls.isActive()).toBe(true);
  });

  it("shows the question on the lock screen through MediaMetadata and tracks play state", () => {
    const session = fakeSession();
    const built: unknown[] = [];
    const controls = createMediaControls({
      mediaSession: session,
      createMetadata: (value) => {
        built.push(value);
        return { wrapped: value };
      },
    });
    controls.activate(handlerSpies());
    controls.setInfo(info);
    controls.setInfo(info);
    expect(built).toHaveLength(1);
    expect(session.metadata).toEqual({ wrapped: info });
    expect(info.title).toBe("Q26 · Meetings & Schedule");
    expect(info.artist).toBe("2JoLab RUN English");
    expect(info.album).toBe("Meetings & Schedule");
    expect(info.artwork![0]!.src).toBe("/2jolab-run/icons/icon-192.png");
    controls.setPlaying(true);
    expect(session.playbackState).toBe("playing");
    controls.setPlaying(false);
    expect(session.playbackState).toBe("paused");
    const next = describeQuestionMedia({ promptLabel: "Q27", packTitle: "Meetings & Schedule", review: false });
    controls.setInfo(next);
    expect(built).toHaveLength(2);
  });

  it("labels a review and works without a pack title", () => {
    const review = describeQuestionMedia({ promptLabel: "Q3", packTitle: null, review: true });
    expect(review.title).toBe("Q3");
    expect(review.album).toBe("間違えた問題の復習");
  });

  it("removes every handler and clears the system display when the session ends", () => {
    const session = fakeSession();
    const controls = createMediaControls({ mediaSession: session });
    const spies = handlerSpies();
    controls.activate(spies);
    const stale = session.handlers.get("play")!;
    controls.setInfo(info);
    controls.setPlaying(true);
    controls.deactivate();
    for (const action of MEDIA_CONTROL_ACTIONS) expect(session.handlers.get(action)).toBeNull();
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe("none");
    expect(controls.isActive()).toBe(false);
    stale();
    expect(spies.play).not.toHaveBeenCalled();
    // Updates after the end are ignored, and a second end is harmless.
    controls.setInfo(info);
    controls.setPlaying(true);
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe("none");
    expect(() => controls.deactivate()).not.toThrow();
  });

  it("does nothing when the browser has no Media Session", () => {
    const controls = createMediaControls({});
    expect(controls.supported).toBe(false);
    expect(() => {
      controls.activate(handlerSpies());
      controls.setInfo(info);
      controls.setPlaying(true);
      controls.deactivate();
    }).not.toThrow();
    expect(controls.isActive()).toBe(false);
  });

  it("falls back cleanly in a test runtime without navigator.mediaSession", () => {
    const controls = createMediaControls();
    expect(() => controls.activate(handlerSpies())).not.toThrow();
  });

  it("keeps the other buttons when the browser refuses one action", () => {
    const session = fakeSession();
    const original = session.setActionHandler.bind(session);
    session.setActionHandler = (action, handler) => {
      if (action === "previoustrack") throw new TypeError("not supported");
      original(action, handler);
    };
    const controls = createMediaControls({ mediaSession: session });
    expect(() => controls.activate(handlerSpies())).not.toThrow();
    expect(session.handlers.has("nexttrack")).toBe(true);
    expect(session.handlers.has("previoustrack")).toBe(false);
  });
});
