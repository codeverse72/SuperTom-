interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Bounded in-memory TTL cache + single-flight deduplicator for admin read endpoints.
 * Dramatically cuts Supabase PostgreSQL round-trips on tab navigation & dashboard refreshes,
 * while invalidating immediately on any mutating admin request.
 */
class AdminResponseCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries = 200;

  public async getOrSet<T>(
    key: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    bypassCache: boolean = false
  ): Promise<T> {
    const now = Date.now();
    if (!bypassCache) {
      const hit = this.store.get(key) as CacheEntry<T> | undefined;
      if (hit && hit.expiresAt > now) {
        return hit.value;
      }

      const pending = this.inflight.get(key) as Promise<T> | undefined;
      if (pending) {
        return pending;
      }
    }

    const promise = (async () => {
      try {
        const value = await fetcher();
        if (this.store.size >= this.maxEntries) {
          const oldestKey = this.store.keys().next().value;
          if (oldestKey) this.store.delete(oldestKey);
        }
        this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();

    if (!bypassCache) {
      this.inflight.set(key, promise);
    }
    return promise;
  }

  public invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  public invalidateAll(): void {
    this.store.clear();
  }
}

export const adminCache = new AdminResponseCache();
