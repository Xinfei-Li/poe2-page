import { isCatalogSiteId } from '../../../../shared/navigation-catalog.ts';
import {
  analyticsSnapshot,
  type AnalyticsRange,
  type NavigationAnalyticsSnapshot,
  type NavigationEvent,
} from '../../../../shared/navigation-analytics.ts';

export class NavigationAnalyticsError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'NavigationAnalyticsError';
    this.status = status;
  }
}

function track(event: NavigationEvent): void {
  try {
    void fetch('/market/api/navigation/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      keepalive: true,
      redirect: 'error',
      body: JSON.stringify(event),
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt navigation, including in restricted browsers.
  }
}

export function trackPageView(): void {
  track({ type: 'pageview' });
}

export function trackSiteClick(siteId: string): void {
  if (isCatalogSiteId(siteId)) track({ type: 'click', siteId });
}

export async function fetchNavigationAnalytics(
  days: AnalyticsRange,
  signal: AbortSignal,
): Promise<NavigationAnalyticsSnapshot> {
  const response = await fetch(`/market/api/navigation/analytics?days=${days}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok)
    throw new NavigationAnalyticsError(
      response.status === 401 || response.status === 403
        ? '登录已失效，请重新登录站长后台。'
        : '统计暂时无法读取，请稍后重试。',
      response.status,
    );
  const snapshot = analyticsSnapshot(await response.json());
  if (!snapshot || snapshot.days !== days) throw new Error('统计资料格式无效，请稍后重试。');
  return snapshot;
}
