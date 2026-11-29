import { describe, expect, it } from "vitest";
import {
  activateSession,
  createReadySession,
  endSession,
  recordHeardQuestion,
} from "../../src/domain/session";

describe("session state transitions", () => {
  it("creates a ready session with cursor restore", () => {
    const s = createReadySession("s1", "part2-sample-v1", "2026-11-29T00:00:00.000Z", "q03");
    expect(s.status).toBe("ready");
    expect(s.endedAt).toBeNull();
    expect(s.cursorQuestionId).toBe("q03");
    expect(s.listenedCount).toBe(0);
    expect(s.heardQuestionIds).toEqual([]);
  });

  it("transitions ready → active → ended", () => {
    const ready = createReadySession("s1", "c1", "2026-11-29T00:00:00.000Z", "q01");
    const active = activateSession(ready);
    expect(active.status).toBe("active");

    const heard = recordHeardQuestion(active, "q01", "q02");
    expect(heard.heardQuestionIds).toEqual(["q01"]);
    expect(heard.listenedCount).toBe(1);
    expect(heard.cursorQuestionId).toBe("q02");

    const ended = endSession(heard, "2026-11-29T00:10:00.000Z");
    expect(ended.status).toBe("ended");
    expect(ended.endedAt).toBe("2026-11-29T00:10:00.000Z");
    expect(ended.listenedCount).toBe(1);
  });

  it("does not duplicate listenedCount on re-listen", () => {
    const active = activateSession(
      createReadySession("s1", "c1", "2026-11-29T00:00:00.000Z", "q01"),
    );
    const once = recordHeardQuestion(active, "q01", "q02");
    const twice = recordHeardQuestion(once, "q01", "q02");
    expect(twice.heardQuestionIds).toEqual(["q01"]);
    expect(twice.listenedCount).toBe(1);
  });

  it("rejects invalid transitions", () => {
    const ready = createReadySession("s1", "c1", "2026-11-29T00:00:00.000Z", null);
    expect(() => recordHeardQuestion(ready, "q01", null)).toThrow();
    const ended = endSession(activateSession(ready), "2026-11-29T00:01:00.000Z");
    expect(() => activateSession(ended)).toThrow();
    expect(() => endSession(ended, "2026-11-29T00:02:00.000Z")).toThrow();
  });
});
