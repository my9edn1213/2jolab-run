import { describe, expect, it, vi, beforeEach } from "vitest";
import { createAudioCache } from "../../src/audio/cache";

class FakeCache {
  private map = new Map<string, Response>();
  async match(request: RequestInfo | URL): Promise<Response | undefined> {
    const key = typeof request === "string" ? request : request.toString();
    return this.map.get(key);
  }
  async put(request: RequestInfo | URL, response: Response): Promise<void> {
    const key = typeof request === "string" ? request : request.toString();
    this.map.set(key, response);
  }
}

class FakeCacheStorage {
  private caches = new Map<string, FakeCache>();
  async open(name: string): Promise<FakeCache> {
    let c = this.caches.get(name);
    if (!c) {
      c = new FakeCache();
      this.caches.set(name, c);
    }
    return c;
  }
}

describe("audio cache gate", () => {
  let cachesApi: FakeCacheStorage;

  beforeEach(() => {
    cachesApi = new FakeCacheStorage();
    vi.stubGlobal("location", { href: "http://localhost/" });
  });

  it("returns success immediately for empty URL list", async () => {
    const cache = createAudioCache(cachesApi as unknown as CacheStorage);
    await expect(cache.ensureCached([])).resolves.toEqual({ ok: true });
    await expect(cache.isCached([])).resolves.toBe(true);
    await expect(cache.cachedCount([])).resolves.toEqual({ ready: 0, total: 0 });
  });

  it("ensureCached fetches and marks urls cached", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "Content-Type": "audio/wav" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const cache = createAudioCache(cachesApi as unknown as CacheStorage);
    const urls = ["/audio/part2/q01.wav", "/audio/part2/q02.wav"];
    const result = await cache.ensureCached(urls);
    expect(result).toEqual({ ok: true });
    await expect(cache.isCached(urls)).resolves.toBe(true);
    await expect(cache.cachedCount(urls)).resolves.toEqual({ ready: 2, total: 2 });
    expect(fetchMock).toHaveBeenCalled();
  });

  it("ensureCached reports failed urls", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    const cache = createAudioCache(cachesApi as unknown as CacheStorage);
    const result = await cache.ensureCached(["/audio/part2/missing.wav"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failedUrls).toEqual(["/audio/part2/missing.wav"]);
    }
    await expect(cache.isCached(["/audio/part2/missing.wav"])).resolves.toBe(false);
  });
});
