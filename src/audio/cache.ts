const CACHE_NAME = "audio-v3";

export type CacheResult =
  | { ok: true }
  | { ok: false; failedUrls: string[]; message: string };

export interface AudioCache {
  ensureCached(urls: string[]): Promise<CacheResult>;
  isCached(urls: string[]): Promise<boolean>;
  cachedCount(urls: string[]): Promise<{ ready: number; total: number }>;
}

function resolveUrl(url: string): string {
  if (typeof location !== "undefined") {
    return new URL(url, location.href).href;
  }
  return url;
}

export function createAudioCache(
  cachesApi?: CacheStorage,
): AudioCache {
  const getCaches = (): CacheStorage => cachesApi ?? caches;
  return {
    async ensureCached(urls) {
      if (urls.length === 0) return { ok: true };
      const cache = await getCaches().open(CACHE_NAME);
      const failedUrls: string[] = [];
      for (const url of urls) {
        const key = resolveUrl(url);
        try {
          const existing = await cache.match(key);
          if (existing) continue;
          const res = await fetch(key, { cache: "reload" });
          if (!res.ok) {
            failedUrls.push(url);
            continue;
          }
          await cache.put(key, res.clone());
        } catch {
          failedUrls.push(url);
        }
      }
      if (failedUrls.length > 0) {
        return {
          ok: false,
          failedUrls,
          message: `Failed to cache ${failedUrls.length} audio URL(s)`,
        };
      }
      return { ok: true };
    },

    async isCached(urls) {
      if (urls.length === 0) return true;
      const cache = await getCaches().open(CACHE_NAME);
      for (const url of urls) {
        const match = await cache.match(resolveUrl(url));
        if (!match) return false;
      }
      return true;
    },

    async cachedCount(urls) {
      if (urls.length === 0) return { ready: 0, total: 0 };
      const cache = await getCaches().open(CACHE_NAME);
      let ready = 0;
      for (const url of urls) {
        const match = await cache.match(resolveUrl(url));
        if (match) ready += 1;
      }
      return { ready, total: urls.length };
    },
  };
}
