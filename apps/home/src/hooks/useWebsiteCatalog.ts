import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatalogSite } from '../../shared/navigation-catalog.ts';
import { fetchWebsiteCatalog } from '../lib/website-catalog';

interface CatalogState {
  sites: CatalogSite[];
  loading: boolean;
  loaded: boolean;
  error: boolean;
}

export function useWebsiteCatalog() {
  const [catalog, setCatalog] = useState<CatalogState>({
    sites: [],
    loading: true,
    loaded: false,
    error: false,
  });
  const request = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const refresh = useCallback(() => {
    const currentRevision = ++revision.current;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setCatalog((previous) => ({ ...previous, loading: true, error: false }));
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    void fetchWebsiteCatalog(controller.signal)
      .then((sites) => {
        if (revision.current !== currentRevision) return;
        setCatalog({ sites, loading: false, loaded: true, error: false });
      })
      .catch(() => {
        if (revision.current !== currentRevision) return;
        setCatalog((previous) => ({ ...previous, loading: false, error: true }));
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (revision.current === currentRevision) request.current = null;
      });
  }, []);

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
