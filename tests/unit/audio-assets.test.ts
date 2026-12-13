import { describe, expect, it } from "vitest";
import shippedManifest from "../../public/content/part2-sample.json";

interface NodeFs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL): Uint8Array;
  readdirSync(path: URL): string[];
}

const fs = (await import(/* @vite-ignore */ "node:" + "fs")) as NodeFs;
const publicDir = new URL("../../public/", import.meta.url);

function bytes(path: string): Uint8Array {
  return fs.readFileSync(new URL(path, publicDir));
}

function ascii(data: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...data.slice(start, start + length));
}

describe("shipped Part 2 audio", () => {
  it("has a real audio file for every question", () => {
    for (const item of shippedManifest.items) {
      expect(fs.existsSync(new URL(item.audioUrl, publicDir)), item.audioUrl).toBe(true);
      expect(item.audioUrl).toBe(`audio/part2/${item.id}.${item.audioUrl.endsWith(".mp3") ? "mp3" : "wav"}`);
    }
  });

  it("keeps the original WAV files and encodes the new packs as MP3 with speech in them", () => {
    for (const item of shippedManifest.items) {
      const data = bytes(item.audioUrl);
      if (item.audioUrl.endsWith(".wav")) {
        expect(ascii(data, 0, 4)).toBe("RIFF");
        expect(ascii(data, 8, 4)).toBe("WAVE");
      } else {
        const id3 = ascii(data, 0, 3) === "ID3";
        const frame = data[0] === 0xff && (data[1]! & 0xe0) === 0xe0;
        expect(id3 || frame, item.audioUrl).toBe(true);
        // About 18-21 seconds at 48 kbps: a silent or truncated file would be far smaller.
        expect(data.length).toBeGreaterThan(80_000);
        expect(data.length).toBeLessThan(400_000);
      }
    }
  });

  it("ships 45 audio files: 5 WAV and 40 MP3, through q45", () => {
    const onDisk = fs.readdirSync(new URL("audio/part2/", publicDir));
    expect(onDisk).toHaveLength(45);
    expect(onDisk.filter((name) => name.endsWith(".wav"))).toHaveLength(5);
    expect(onDisk.filter((name) => name.endsWith(".mp3"))).toHaveLength(40);
    expect(onDisk).toContain("q26.mp3");
    expect(onDisk).toContain("q45.mp3");
  });

  it("keeps the content copy in sync with the shipped manifest", () => {
    const copy = JSON.parse(new TextDecoder().decode(fs.readFileSync(new URL("../content/part2-sample.json", publicDir))));
    expect(copy).toEqual(JSON.parse(new TextDecoder().decode(bytes("content/part2-sample.json"))));
  });

  it("ships no audio file that the manifest does not use", () => {
    const used = new Set(shippedManifest.items.map((item) => item.audioUrl.replace("audio/part2/", "")));
    const onDisk = fs.readdirSync(new URL("audio/part2/", publicDir));
    expect(onDisk.sort()).toEqual([...used].sort());
  });
});
