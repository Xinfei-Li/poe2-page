import { admin, hash } from '../../market/server/auth.ts';
import { json } from '../../market/server/http.ts';
import {
  analyticsRanges,
  navigationEvent,
  type AnalyticsRange,
  type NavigationAnalyticsSnapshot,
} from '../shared/navigation-analytics.ts';
import { readNavigationCatalog, readNavigationSite } from './navigation-catalog-api.ts';
import { readJson } from './read-json.ts';
import { isPublicCatalogSite } from '../shared/navigation-catalog.ts';

type AnalyticsEnv = Parameters<typeof readNavigationCatalog>[0] & { ADMIN_PASSWORD?: string };
const eventsPath = '/market/api/navigation/events';
const analyticsPath = '/market/api/navigation/analytics';
const minute = 60_000;
const dayLength = 86_400_000;

async function recordEvent(request: Request, env: AnalyticsEnv): Promise<Response> {
  const parsed = await readJson(request, 1024);
  if (parsed.error) return parsed.error;
  const event = navigationEvent(parsed.value);
  if (!event) return json({ error: '统计事件格式无效。' }, 400);
  if (!env.ADMIN_PASSWORD) return json({ error: '统计暂未配置。' }, 503);
  const now = Date.now();
  const bucket = Math.floor(now / minute);
  // A secret and rotating minute bucket prevent storing a stable visitor identifier.
  const ipHash = await hash(
    `${env.ADMIN_PASSWORD}\u0000navigation-events\u0000${bucket}\u0000${request.headers.get('cf-connecting-ip') || 'local'}`,
  );
  await env.DB.prepare('DELETE FROM navigation_event_limits WHERE reset<=?').bind(now).run();
  const allowance = await env.DB.prepare(
    'INSERT INTO navigation_event_limits(ip_hash,count,reset) VALUES(?,1,?) ' +
      'ON CONFLICT(ip_hash) DO UPDATE SET count=count+1 WHERE count<180 RETURNING count',
  )
    .bind(ipHash, (bucket + 1) * minute)
    .first();
  if (!allowance) {
    const response = json({ error: '统计请求过于频繁。' }, 429);
    response.headers.set(
      'Retry-After',
      String(Math.max(1, Math.ceil(((bucket + 1) * minute - now) / 1000))),
    );
    return response;
  }
  if (event.type === 'click') {
    const site = await readNavigationSite(env, event.siteId);
    if (!site || !isPublicCatalogSite(site)) return json({ error: '网站不在公共目录中。' }, 400);
  }
  const day = new Date(now).toISOString().slice(0, 10);
  const statement =
    event.type === 'pageview'
      ? env.DB.prepare(
          'INSERT INTO navigation_daily_views(day,views) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET views=views+1',
        ).bind(day)
      : env.DB.prepare(
          'INSERT INTO navigation_daily_clicks(day,site_id,clicks) VALUES(?,?,1) ON CONFLICT(day,site_id) DO UPDATE SET clicks=clicks+1',
        ).bind(day, event.siteId);
  await statement.run();
  return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });
}

async function summary(
  env: AnalyticsEnv,
  days: AnalyticsRange,
): Promise<NavigationAnalyticsSnapshot> {
  const endDate = new Date().toISOString().slice(0, 10);
  const start = Date.parse(endDate) - (days - 1) * dayLength;
  const startDate = new Date(start).toISOString().slice(0, 10);
  const [catalog, views, clicks, ranking, pending] = await Promise.all([
    readNavigationCatalog(env),
    env.DB.prepare(
      'SELECT day,views FROM navigation_daily_views WHERE day BETWEEN ? AND ? ORDER BY day',
    )
      .bind(startDate, endDate)
      .all<{ day: string; views: number }>(),
    env.DB.prepare(
      'SELECT day,SUM(clicks) AS clicks FROM navigation_daily_clicks WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day',
    )
      .bind(startDate, endDate)
      .all<{ day: string; clicks: number }>(),
    env.DB.prepare(
      'SELECT site_id AS id,SUM(clicks) AS clicks FROM navigation_daily_clicks WHERE day BETWEEN ? AND ? GROUP BY site_id ORDER BY clicks DESC,site_id LIMIT 20',
    )
      .bind(startDate, endDate)
      .all<{ id: string; clicks: number }>(),
    env.DB.prepare(
      "SELECT COUNT(*) AS count FROM navigation_submissions WHERE status='pending'",
    ).first<{ count: number }>(),
  ]);
  const viewDays = new Map(views.results.map((row) => [row.day, row.views]));
  const clickDays = new Map(clicks.results.map((row) => [row.day, row.clicks]));
  const daily = Array.from({ length: days }, (_, index) => {
    const date = new Date(start + index * dayLength).toISOString().slice(0, 10);
    return { date, pageviews: viewDays.get(date) ?? 0, clicks: clickDays.get(date) ?? 0 };
  });
  const byId = new Map(catalog.map((site) => [site.id, site]));
  return {
    days,
    startDate,
    endDate,
    totalViews: daily.reduce((sum, row) => sum + row.pageviews, 0),
    totalClicks: daily.reduce((sum, row) => sum + row.clicks, 0),
    daily,
    topSites: ranking.results.map((row) => {
      const site = byId.get(row.id);
      return {
        id: row.id,
        title: site?.title ?? '已删除网站',
        url: site?.url ?? null,
        clicks: row.clicks,
        hidden: site ? !isPublicCatalogSite(site) : false,
        deleted: !site,
      };
    }),
    pendingSubmissions: pending?.count ?? 0,
    publicSites: catalog.filter(isPublicCatalogSite).length,
    hiddenSites: catalog.filter((site) => !isPublicCatalogSite(site)).length,
  };
}

export async function navigationAnalyticsApi(
  request: Request,
  env: AnalyticsEnv,
  url = new URL(request.url),
): Promise<Response | null> {
  if (![eventsPath, analyticsPath].includes(url.pathname)) return null;
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== url.origin)
    return json({ error: '无效来源。' }, 403);
  if (url.pathname === eventsPath)
    return request.method === 'POST'
      ? recordEvent(request, env)
      : json({ error: 'Method not allowed' }, 405);
  if (!(await admin(request, env))) return json({ error: '只有站长可以查看访问统计。' }, 403);
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const rawDays = url.searchParams.get('days') ?? '7';
  if (
    !analyticsRanges.some((range) => String(range) === rawDays) ||
    url.searchParams.getAll('days').length > 1
  )
    return json({ error: '请选择今日、近 7 天或近 30 天。' }, 400);
  return json(await summary(env, Number(rawDays) as AnalyticsRange));
}
