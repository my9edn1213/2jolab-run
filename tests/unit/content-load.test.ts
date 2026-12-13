import { describe, expect, it } from "vitest";
import sourceManifest from "../../content/part2-sample.json";
import shippedManifest from "../../public/content/part2-sample.json";
import { ContentLoadError, parseLearningContent, withBase } from "../../src/content/load";

describe("withBase", () => {
  it("prefixes app-relative paths and leaves absolute URLs alone", () => {
    const base = import.meta.env.BASE_URL;
    expect(withBase("audio/part2/q01.wav")).toBe(`${base}audio/part2/q01.wav`);
    expect(withBase("/audio/part2/q01.wav")).toBe(`${base}audio/part2/q01.wav`);
    expect(withBase("https://example.com/a.wav")).toBe("https://example.com/a.wav");
    expect(withBase("http://example.com/a.wav")).toBe("http://example.com/a.wav");
  });
});

describe("parseLearningContent", () => {
  const valid = {
    id: "part2-sample-v1",
    title: "Part 2 Sample",
    part: "part2",
    items: [
      {
        id: "q01",
        order: 0,
        audioUrl: "audio/part2/q01.wav",
        transcript: "Where is the station?",
        promptLabel: "Q1",
        correctChoice: "A",
        choices: {
          A: "It's about two blocks that way.",
          B: "Yes, I take the subway every day.",
          C: "The train leaves at noon.",
        },
      },
    ],
  };

  it("parses a Part 2 manifest and resolves audio against the base URL", () => {
    const content = parseLearningContent(valid);
    expect(content).toEqual({
      id: "part2-sample-v1",
      title: "Part 2 Sample",
      part: "part2",
      items: [
        {
          id: "q01",
          order: 0,
          audioUrl: `${import.meta.env.BASE_URL}audio/part2/q01.wav`,
          transcript: "Where is the station?",
          promptLabel: "Q1",
          correctChoice: "A",
          choices: {
            A: "It's about two blocks that way.",
            B: "Yes, I take the subway every day.",
            C: "The train leaves at noon.",
          },
        },
      ],
    });
  });

  it("omits promptLabel when the manifest does not set one", () => {
    const { promptLabel: _label, ...item } = valid.items[0];
    const content = parseLearningContent({ ...valid, items: [item] });
    expect(_label).toBe("Q1");
    expect(content.items[0].promptLabel).toBeUndefined();
  });

  it("rejects manifests that break the content contract", () => {
    expect(() => parseLearningContent(null)).toThrow(ContentLoadError);
    expect(() => parseLearningContent({ ...valid, part: "part1" })).toThrow(/part2/);
    expect(() => parseLearningContent({ ...valid, items: [] })).toThrow(/items/);
    expect(() =>
      parseLearningContent({
        ...valid,
        items: [{ ...valid.items[0], order: 1.5 }],
      }),
    ).toThrow(/order/);
    expect(() =>
      parseLearningContent({
        ...valid,
        items: [{ ...valid.items[0], transcript: "" }],
      }),
    ).toThrow(/transcript/);
    expect(() =>
      parseLearningContent({
        ...valid,
        items: [{ ...valid.items[0], correctChoice: "D" }],
      }),
    ).toThrow(/correctChoice/);
    expect(() =>
      parseLearningContent({
        ...valid,
        items: [{ ...valid.items[0], choices: { A: "only" } }],
      }),
    ).toThrow(/choices/);
  });

  it("parses the shipped sample and matches the spec copy", () => {
    expect(sourceManifest).toEqual(shippedManifest);

    const content = parseLearningContent(shippedManifest);
    expect(content.id).toBe("part2-sample-v1");
    expect(content.part).toBe("part2");
    expect(content.items.slice(0, 5).map((item) => item.id)).toEqual(["q01", "q02", "q03", "q04", "q05"]);
    expect(content.items[0]?.audioUrl).toBe(`${import.meta.env.BASE_URL}audio/part2/q01.wav`);
    expect(content.items[0]?.promptLabel).toBe("Q1");
    expect(content.items.every((item) => item.transcript.length > 0)).toBe(true);
    expect(content.items.slice(0, 5).map((item) => item.correctChoice)).toEqual(["A", "B", "C", "A", "B"]);
    expect(content.items[0]?.choices.A).toBe("It's about two blocks that way.");
    expect(content.items[1]?.choices.B).toBe("No, not at all.");
    expect(content.items[2]?.choices.C).toBe("At three o'clock.");
    expect(content.items[3]?.choices.A).toBe("Ms. Tanaka is scheduled to.");
    expect(content.items[4]?.choices.B).toBe("Yes, I sent my comments this morning.");
  });

  it("keeps the first five items in the sample pack with their original audio", () => {
    const content = parseLearningContent(shippedManifest);
    const first = content.items.slice(0, 5);
    expect(first.every((item) => item.packId === "sample")).toBe(true);
    expect(first.every((item) => item.audioUrl.endsWith(".wav"))).toBe(true);
  });

  it("parses packs and fills in the first pack for items without one", () => {
    const content = parseLearningContent({
      ...valid,
      packs: [{ id: "p1", title: "One" }, { id: "p2", title: "Two", description: "more" }],
      items: [valid.items[0], { ...valid.items[0], id: "q02", order: 1, packId: "p2" }],
    });
    expect(content.packs).toEqual([{ id: "p1", title: "One" }, { id: "p2", title: "Two", description: "more" }]);
    expect(content.items.map((item) => item.packId)).toEqual(["p1", "p2"]);
  });

  it("rejects broken packs and duplicate item ids", () => {
    expect(() => parseLearningContent({ ...valid, packs: [] })).toThrow(/packs/);
    expect(() => parseLearningContent({ ...valid, packs: [{ id: "all", title: "x" }] })).toThrow(/all/);
    expect(() =>
      parseLearningContent({ ...valid, packs: [{ id: "p", title: "a" }, { id: "p", title: "b" }] }),
    ).toThrow(/duplicate pack/);
    expect(() =>
      parseLearningContent({
        ...valid,
        packs: [{ id: "p1", title: "One" }],
        items: [{ ...valid.items[0], packId: "nope" }],
      }),
    ).toThrow(/unknown pack/);
    expect(() =>
      parseLearningContent({ ...valid, items: [valid.items[0], { ...valid.items[0], order: 1 }] }),
    ).toThrow(/duplicate item/);
  });
});
