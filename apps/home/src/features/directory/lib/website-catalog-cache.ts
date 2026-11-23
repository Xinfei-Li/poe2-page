import type { CatalogSite } from '../../../../shared/navigation-catalog.ts';
import { parseWebsiteCatalog } from './website-catalog.ts';

export const CATALOG_CACHE_KEY = 'poe2.page.public-catalog.v1';
export const CATALOG_CACHE_MAX_AGE = 24 * 60 * 60 * 1000;
const maxCacheLength = 2_000_000;
type CacheStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface WebsiteCatalogCache {
  version: 1;
  cachedAt: number;
  sites: CatalogSite[];
}

export function isCatalogCacheRecent(cachedAt: unknown, now = Date.now()): cachedAt is number {
  return (
    Number.isSafeInteger(cachedAt) &&
    Number.isSafeInteger(now) &&
    (cachedAt as number) > 0 &&
    (cachedAt as number) <= now &&
    now - (cachedAt as number) < CATALOG_CACHE_MAX_AGE
  );
}

function discard(storage: CacheStorage): void {
  try {
    storage.removeItem(CATALOG_CACHE_KEY);
  } catch {
    // Read-only or unavailable browser storage must not prevent network navigation.
  }
}

export function readWebsiteCatalogCache(
  storage: CacheStorage,
  now = Date.now(),
): WebsiteCatalogCache | null {
  try {
    const raw = storage.getItem(CATALOG_CACHE_KEY);
    if (raw === null) return null;
    if (raw.length > maxCacheLength) throw new Error('Catalog cache exceeds its size limit.');
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Invalid catalog cache.');
    const record = value as Record<string, unknown>;
    if (
      record.version !== 1 ||
      Object.keys(record).some((key) => !['version', 'cachedAt', 'sites'].includes(key)) ||
      !isCatalogCacheRecent(record.cachedAt, now)
    )
      throw new Error('Invalid or expired catalog cache.');
    return {
      version: 1,
      cachedAt: record.cachedAt,
      sites: parseWebsiteCatalog(record),
    };
  } catch {
    discard(storage);
    return null;
  }
}

/** Only successful, validated network snapshots can replace the public read cache. */
export function writeWebsiteCatalogCache(
  storage: CacheStorage,
  sites: CatalogSite[],
  now = Date.now(),
): boolean {
  try {
    if (!isCatalogCacheRecent(now, now)) throw new Error('Invalid catalog cache timestamp.');
    const cache: WebsiteCatalogCache = {
      version: 1,
      cachedAt: now,
      sites: parseWebsiteCatalog({ sites }),
    };
    const raw = JSON.stringify(cache);
    if (raw.length > maxCacheLength) throw new Error('Catalog cache exceeds its size limit.');
    storage.setItem(CATALOG_CACHE_KEY, raw);
    return true;
  } catch {
    // Do not leave a superseded directory behind if replacement fails (for example quota).
    discard(storage);
    return false;
  }
}
