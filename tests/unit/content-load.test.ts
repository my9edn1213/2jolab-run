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
  });

  it("parses the shipped sample and matches the spec copy", () => {
    expect(sourceManifest).toEqual(shippedManifest);

    const content = parseLearningContent(shippedManifest);
    expect(content.id).toBe("part2-sample-v1");
    expect(content.part).toBe("part2");
    expect(content.items.map((item) => item.id)).toEqual(["q01", "q02", "q03", "q04", "q05"]);
    expect(content.items[0]?.audioUrl).toBe(`${import.meta.env.BASE_URL}audio/part2/q01.wav`);
    expect(content.items[0]?.promptLabel).toBe("Q1");
    expect(content.items.every((item) => item.transcript.length > 0)).toBe(true);
  });
});
