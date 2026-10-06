import { catalogWebsiteUrl, isCatalogSiteId } from './navigation-catalog.ts';

export const analyticsRanges = [1, 7, 30] as const;
export type AnalyticsRange = (typeof analyticsRanges)[number];
export type NavigationEvent = { type: 'pageview' } | { type: 'click'; siteId: string };
export interface AnalyticsDay {
  date: string;
  pageviews: number;
  clicks: number;
}
export interface AnalyticsSite {
  id: string;
  title: string;
  url: string | null;
  clicks: number;
  hidden: boolean;
  deleted: boolean;
}
export interface NavigationAnalyticsSnapshot {
  days: AnalyticsRange;
  startDate: string;
  endDate: string;
  totalViews: number;
  totalClicks: number;
  daily: AnalyticsDay[];
  topSites: AnalyticsSite[];
  pendingSubmissions: number;
  publicSites: number;
  hiddenSites: number;
}

export function navigationEvent(value: unknown): NavigationEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (body.type === 'pageview' && Object.keys(body).length === 1) return { type: 'pageview' };
  if (body.type === 'click' && Object.keys(body).length === 2 && isCatalogSiteId(body.siteId))
    return { type: 'click', siteId: body.siteId };
  return null;
}

const count = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const date = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

export function analyticsSnapshot(value: unknown): NavigationAnalyticsSnapshot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (
    !analyticsRanges.some((range) => range === body.days) ||
    !date(body.startDate) ||
    !date(body.endDate) ||
    !['totalViews', 'totalClicks', 'pendingSubmissions', 'publicSites', 'hiddenSites'].every(
      (key) => count(body[key]),
    ) ||
    !Array.isArray(body.daily) ||
    body.daily.length !== body.days ||
    !Array.isArray(body.topSites) ||
    body.topSites.length > 20
  )
    return null;
  for (const [index, day] of body.daily.entries()) {
    if (
      !day ||
      typeof day !== 'object' ||
      !date(day.date) ||
      !count(day.pageviews) ||
      !count(day.clicks) ||
      day.date !==
        new Date(Date.parse(body.startDate) + index * 86_400_000).toISOString().slice(0, 10)
    )
      return null;
  }
  if (
    body.daily.at(-1).date !== body.endDate ||
    body.daily.reduce((sum, day) => sum + day.pageviews, 0) !== body.totalViews ||
    body.daily.reduce((sum, day) => sum + day.clicks, 0) !== body.totalClicks
  )
    return null;
  const ids = new Set<string>();
  for (const site of body.topSites) {
    if (
      !site ||
      typeof site !== 'object' ||
      !isCatalogSiteId(site.id) ||
      ids.has(site.id) ||
      typeof site.title !== 'string' ||
      !site.title ||
      site.title.length > 60 ||
      !count(site.clicks) ||
      typeof site.hidden !== 'boolean' ||
      typeof site.deleted !== 'boolean' ||
      (site.deleted
        ? site.url !== null
        : typeof site.url !== 'string' || catalogWebsiteUrl(site.url) !== site.url)
    )
      return null;
    ids.add(site.id);
  }
  return body as unknown as NavigationAnalyticsSnapshot;
}
