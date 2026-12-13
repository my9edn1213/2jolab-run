import { describe, expect, it } from "vitest";
import shippedManifest from "../../public/content/part2-sample.json";
import { parseLearningContent } from "../../src/content/load";
import {
  ALL_PACKS,
  isKnownPack,
  listPacks,
  loadSelectedPack,
  packLabel,
  resolvePlaylistStart,
  saveSelectedPack,
  selectPack,
} from "../../src/content/packs";
import { summarizeProgress } from "../../src/domain/progress";
import type { LearnerProgress, LearningContent, LearningSession } from "../../src/domain/types";

const content = parseLearningContent(shippedManifest);

function progressWith(ids: string[], next: string | null = null): LearnerProgress {
  return { contentId: content.id, completedQuestionIds: ids, nextQuestionId: next, updatedAt: "2026-12-13T00:00:00.000Z" };
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size;
    },
  } as Storage;
}

describe("shipped question packs", () => {
  it("ships the sample pack plus four original packs", () => {
    expect(listPacks(content).map((pack) => pack.id)).toEqual(["sample", "office", "daily", "meetings", "customer"]);
    expect(selectPack(content, "sample").items).toHaveLength(5);
    expect(selectPack(content, "office").items).toHaveLength(10);
    expect(selectPack(content, "daily").items).toHaveLength(10);
    expect(selectPack(content, "meetings").items).toHaveLength(10);
    expect(selectPack(content, "customer").items).toHaveLength(10);
    expect(content.items).toHaveLength(45);
  });

  it("gives every item a transcript, three distinct choices, and exactly one correct choice", () => {
    const transcripts = new Set<string>();
    for (const item of content.items) {
      expect(item.transcript.trim().length).toBeGreaterThan(5);
      transcripts.add(item.transcript);
      const values = [item.choices.A, item.choices.B, item.choices.C];
      expect(new Set(values).size).toBe(3);
      expect(["A", "B", "C"].filter((key) => key === item.correctChoice)).toHaveLength(1);
    }
    expect(transcripts.size).toBe(content.items.length);
  });

  it("keeps ids, order, and labels unique and in sequence", () => {
    content.items.forEach((item, index) => {
      expect(item.order).toBe(index);
      expect(item.id).toBe(`q${String(index + 1).padStart(2, "0")}`);
      expect(item.promptLabel).toBe(`Q${index + 1}`);
    });
  });

  it("keeps the v0.9 packs at q26-q45 with balanced answers", () => {
    const added = content.items.filter((item) => item.packId === "meetings" || item.packId === "customer");
    expect(added.map((item) => item.id)).toEqual(
      Array.from({ length: 20 }, (_, index) => `q${index + 26}`),
    );
    expect(selectPack(content, "meetings").items.map((item) => item.id)).toEqual(added.slice(0, 10).map((item) => item.id));
    for (const key of ["A", "B", "C"] as const) {
      const count = added.filter((item) => item.correctChoice === key).length;
      expect(count).toBeGreaterThanOrEqual(6);
      expect(count).toBeLessThanOrEqual(7);
    }
    for (const item of added) expect(item.audioUrl.endsWith(`audio/part2/${item.id}.mp3`)).toBe(true);
  });

  it("keeps the earlier ids, audio, and answers unchanged", () => {
    const first = content.items.slice(0, 25);
    expect(first.map((item) => item.correctChoice).join("")).toBe("ABCABACBABCABCABACBCABCAC");
    expect(first.slice(0, 5).every((item) => item.audioUrl.endsWith(".wav"))).toBe(true);
    expect(first[24]!.transcript).toBe("Shall I call a taxi for you?");
  });

  it("spreads the correct answers across A, B, and C in the new packs", () => {
    const fresh = content.items.filter((item) => item.packId !== "sample");
    for (const key of ["A", "B", "C"] as const) {
      expect(fresh.filter((item) => item.correctChoice === key).length).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("pack selection", () => {
  it("plays every pack in order for 'all' and for an unknown pack", () => {
    expect(selectPack(content, ALL_PACKS)).toBe(content);
    expect(selectPack(content, "gone")).toBe(content);
    expect(isKnownPack(content, "gone")).toBe(false);
    expect(isKnownPack(content, "office")).toBe(true);
  });

  it("labels packs with their question count", () => {
    expect(packLabel(content, ALL_PACKS)).toBe("すべてのパック（45問）");
    expect(packLabel(content, "meetings")).toBe("Meetings & Schedule（10問）");
    expect(packLabel(content, "customer")).toBe("Customer & Requests（10問）");
    expect(packLabel(content, "office")).toBe("Office（10問）");
  });

  it("treats an older manifest without packs as one pack", () => {
    const old: LearningContent = { ...content, packs: undefined, items: content.items.slice(0, 5).map(({ packId: _p, ...item }) => item) };
    expect(listPacks(old)).toEqual([{ id: "default", title: old.title }]);
    expect(selectPack(old, "default").items).toHaveLength(5);
  });

  it("continues with the new packs after the first five are done", () => {
    const all = selectPack(content, ALL_PACKS);
    const firstFive = ["q01", "q02", "q03", "q04", "q05"];
    expect(resolvePlaylistStart(all, null)).toBe("q01");
    expect(resolvePlaylistStart(all, progressWith(firstFive, null))).toBe("q06");
    expect(resolvePlaylistStart(all, progressWith(firstFive, "q09"))).toBe("q09");
  });

  it("starts a pack at its first unheard item when the saved cursor is elsewhere", () => {
    const daily = selectPack(content, "daily");
    expect(resolvePlaylistStart(daily, progressWith(["q16", "q17"], "q03"))).toBe("q18");
    const everything = content.items.map((item) => item.id);
    expect(resolvePlaylistStart(daily, progressWith(everything, null))).toBe("q16");
  });

  it("remembers the chosen pack", () => {
    const storage = memoryStorage();
    expect(loadSelectedPack(storage)).toBe(ALL_PACKS);
    saveSelectedPack(storage, "office");
    expect(loadSelectedPack(storage)).toBe("office");
    expect(loadSelectedPack(null)).toBe(ALL_PACKS);
  });
});

describe("progress across packs", () => {
  const ended: LearningSession = {
    id: "s1",
    contentId: content.id,
    startedAt: "2026-12-13T00:00:00.000Z",
    endedAt: "2026-12-13T00:20:00.000Z",
    status: "ended",
    heardQuestionIds: ["q01", "q02", "q06"],
    listenedCount: 3,
    distanceMeters: null,
    distanceStatus: "unavailable",
    cursorQuestionId: "q07",
  };

  it("counts completion over every pack and per pack", () => {
    const summary = summarizeProgress([ended], progressWith(["q01", "q02", "q06", "old-id"]), content);
    expect(summary.uniqueCompletedCount).toBe(3);
    expect(summary.totalQuestionCount).toBe(45);
    expect(summary.completionRatio).toBeCloseTo(3 / 45);
    expect(summary.packs).toEqual([
      { id: "sample", title: "Sample", completed: 2, total: 5 },
      { id: "office", title: "Office", completed: 1, total: 10 },
      { id: "daily", title: "Daily & Travel", completed: 0, total: 10 },
      { id: "meetings", title: "Meetings & Schedule", completed: 0, total: 10 },
      { id: "customer", title: "Customer & Requests", completed: 0, total: 10 },
    ]);
  });

  it("leaves out per-pack rows for content without packs", () => {
    const old: LearningContent = { ...content, packs: undefined };
    expect(summarizeProgress([ended], null, old).packs).toBeUndefined();
  });
});
