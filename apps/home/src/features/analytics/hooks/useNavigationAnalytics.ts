import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnalyticsRange,
  NavigationAnalyticsSnapshot,
} from '../../../../shared/navigation-analytics.ts';
import { fetchNavigationAnalytics, NavigationAnalyticsError } from '../lib/navigation-analytics';

export function useNavigationAnalytics() {
  const [days, setDays] = useState<AnalyticsRange>(7);
  const [data, setData] = useState<NavigationAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const refresh = useCallback(() => {
    const current = ++revision.current;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError('');
    setUnauthorized(false);
    const timeout = window.setTimeout(() => request.abort(), 15_000);
    void fetchNavigationAnalytics(days, request.signal)
      .then((snapshot) => {
        if (revision.current === current) setData(snapshot);
      })
      .catch((failure: unknown) => {
        if (revision.current !== current) return;
        const denied =
          failure instanceof NavigationAnalyticsError && [401, 403].includes(failure.status);
        setUnauthorized(denied);
        setError(
          failure instanceof Error && failure.name !== 'AbortError'
            ? failure.message
            : '统计读取超时，请重试。',
        );
        if (denied) setData(null);
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (revision.current === current) setLoading(false);
      });
  }, [days]);
  useEffect(() => {
    refresh();
    return () => {
      revision.current++;
      controller.current?.abort();
    };
  }, [refresh]);
  return {
    days,
    setDays,
    data: data?.days === days ? data : null,
    loading,
    error,
    unauthorized,
    refresh,
  };
}
