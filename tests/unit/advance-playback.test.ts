import { describe, expect, it } from "vitest";
import { shouldAutoplayAfter } from "../../src/audio/advance";

describe("shouldAutoplayAfter", () => {
  it("does not start audio after an on-screen A/B/C answer", () => {
    expect(shouldAutoplayAfter("button")).toBe(false);
  });

  it("keeps playback going after a voice answer or a skip", () => {
    expect(shouldAutoplayAfter("voice")).toBe(true);
    expect(shouldAutoplayAfter("skip")).toBe(true);
  });
});
