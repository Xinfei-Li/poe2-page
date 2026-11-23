import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatalogSite } from '../../../../shared/navigation-catalog.ts';
import { fetchWebsiteCatalog } from '../lib/website-catalog';
import {
  CATALOG_CACHE_MAX_AGE,
  isCatalogCacheRecent,
  readWebsiteCatalogCache,
  writeWebsiteCatalogCache,
} from '../lib/website-catalog-cache';

interface CatalogState {
  sites: CatalogSite[];
  loading: boolean;
  loaded: boolean;
  error: boolean;
  cachedAt: number | null;
  isCached: boolean;
}

function initialCatalog(): CatalogState {
  const empty: CatalogState = {
    sites: [],
    loading: true,
    loaded: false,
    error: false,
    cachedAt: null,
    isCached: false,
  };
  try {
    const cache = readWebsiteCatalogCache(localStorage);
    return cache
      ? { ...empty, sites: cache.sites, loaded: true, cachedAt: cache.cachedAt, isCached: true }
      : empty;
  } catch {
    return empty;
  }
}

function retainedCatalog(previous: CatalogState): CatalogState {
  return isCatalogCacheRecent(previous.cachedAt)
    ? { ...previous, isCached: true }
    : { ...previous, sites: [], loaded: false, cachedAt: null, isCached: false };
}

export function useWebsiteCatalog() {
  const [catalog, setCatalog] = useState<CatalogState>(initialCatalog);
  const request = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const refresh = useCallback(() => {
    const currentRevision = ++revision.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setCatalog((previous) => ({ ...retainedCatalog(previous), loading: true, error: false }));
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    void fetchWebsiteCatalog(controller.signal)
      .then((sites) => {
        if (revision.current !== currentRevision) return;
        const cachedAt = Date.now();
        try {
          writeWebsiteCatalogCache(localStorage, sites, cachedAt);
        } catch {
          // Accessing localStorage itself can throw when browser storage is disabled.
        }
        setCatalog({
          sites,
          loading: false,
          loaded: true,
          error: false,
          cachedAt,
          isCached: false,
        });
      })
      .catch(() => {
        if (revision.current !== currentRevision) return;
        setCatalog((previous) => ({ ...retainedCatalog(previous), loading: false, error: true }));
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (revision.current === currentRevision) request.current = null;
      });
  }, []);

  useEffect(() => {
    if (catalog.cachedAt === null) return;
    const remaining = Math.max(0, catalog.cachedAt + CATALOG_CACHE_MAX_AGE - Date.now());
    const expiry = window.setTimeout(() => {
      try {
        // Re-read before discarding: another tab may have stored a newer snapshot.
        readWebsiteCatalogCache(localStorage);
      } catch {
        // Expiry of the in-memory snapshot must still apply without browser storage.
      }
      refresh();
    }, remaining);
    return () => window.clearTimeout(expiry);
  }, [catalog.cachedAt, refresh]);

  useEffect(() => {
    refresh();
    let refreshTimer: number | undefined;
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      // Switching tabs can fire both events; combine them into one refresh.
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(refresh, 100);
    };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
      window.clearTimeout(refreshTimer);
      revision.current++;
      request.current?.abort();
      request.current = null;
    };
  }, [refresh]);

  return { ...catalog, refresh };
}
