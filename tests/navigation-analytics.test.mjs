import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { navigationAnalyticsApi } from '../apps/home/server/navigation-analytics.ts';
import { analyticsSnapshot } from '../apps/home/shared/navigation-analytics.ts';
import {
  trackPageView,
  trackSiteClick,
} from '../apps/home/src/features/analytics/lib/navigation-analytics.ts';
import { websiteCatalog } from '../apps/home/data/navigation.ts';
import { hash } from '../apps/home/server/auth.ts';

const origin = 'https://poe2.page';
const events = '/api/navigation/events';
const analytics = '/api/navigation/analytics';
const site = websiteCatalog[0];
const dayLength = 86_400_000;

function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../apps/home/server/schema.sql', import.meta.url), 'utf8'));
  const migration = readFileSync(
    new URL('../migrations/0003-navigation-analytics.sql', import.meta.url),
    'utf8',
  );
  db.exec(migration);
  db.exec(migration);
  t.after(() => db.close());
  const queries = [];
  const DB = {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        values: [],
        bind(...values) {
          this.values = values;
          return this;
        },
        async first() {
          queries.push({ sql, values: this.values });
          return statement.get(...this.values) ?? null;
        },
        async all() {
          queries.push({ sql, values: this.values });
          return { results: statement.all(...this.values) };
        },
        async run() {
          queries.push({ sql, values: this.values });
          return { meta: { changes: statement.run(...this.values).changes } };
        },
      };
    },
    async batch(statements) {
      return Promise.all(statements.map((statement) => statement.run()));
    },
  };
  const env = { DB, ADMIN_PASSWORD: 'analytics-unit-secret' };
  const request = (path, method = 'GET', body, options = {}) => {
    const headers = new Headers({
      origin,
      'content-type': 'application/json',
      'cf-connecting-ip': '203.0.113.21',
      ...options.headers,
    });
    if (options.withoutOrigin) headers.delete('origin');
    return navigationAnalyticsApi(
      new Request(origin + path, {
        method,
        headers,
        body:
          body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
      env,
    );
  };
  const login = async () => {
    const token = 'a'.repeat(64);
    db.prepare('INSERT OR REPLACE INTO sessions(token,expires) VALUES(?,?)').run(
      await hash(token),
      Date.now() + 60_000,
    );
    return `poe2_admin_session=${token}`;
  };
  const summary = async (days = 7) => {
    const response = await request(`${analytics}?days=${days}`, 'GET', undefined, {
      headers: { cookie: await login() },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.ok(analyticsSnapshot(body));
    return body;
  };
  return { db, env, request, login, summary, queries };
}

test('analytics events accept exact minimal fields and reject private data or identifiers', async (t) => {
  const { request, db } = setup(t);
  for (const body of [
    null,
    [],
    {},
    { type: 'other' },
    { type: 'click' },
    { type: 'click', siteId: 'custom:private' },
    { type: 'click', siteId: site.id, url: site.url },
    { type: 'pageview', userId: 'visitor' },
    { type: 'pageview', favorites: [] },
  ]) {
    assert.equal((await request(events, 'POST', body)).status, 400);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_event_limits').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_daily_views').get().n, 0);
});

test('analytics origin, media type and actual streamed body size are enforced', async (t) => {
  const { request } = setup(t);
  for (const badOrigin of ['https://evil.example', 'null', 'https://poe2.page.evil.example']) {
    assert.equal(
      (await request(events, 'POST', { type: 'pageview' }, { headers: { origin: badOrigin } }))
        .status,
      403,
    );
  }
  assert.equal(
    (await request(events, 'POST', { type: 'pageview' }, { withoutOrigin: true })).status,
    403,
  );
  assert.equal(
    (
      await request(
        events,
        'POST',
        { type: 'pageview' },
        { headers: { 'content-type': 'text/plain' } },
      )
    ).status,
    415,
  );
  assert.equal((await request(events, 'POST', '{broken')).status, 400);
  assert.equal(
    (
      await request(
        events,
        'POST',
        JSON.stringify({ type: 'pageview', padding: '字'.repeat(400) }),
        { headers: { 'content-length': '2' } },
      )
    ).status,
    413,
  );
  assert.equal((await request(events)).status, 405);
  assert.equal(await request('/api/unrelated'), null);
});

test('concurrent counts are atomic and snapshots contain UTC totals without visitor details', async (t) => {
  const { request, db, summary } = setup(t);
  const requests = [
    ...Array.from({ length: 24 }, () => ({ type: 'pageview' })),
    ...Array.from({ length: 17 }, () => ({ type: 'click', siteId: site.id })),
  ];
  const responses = await Promise.all(requests.map((event) => request(events, 'POST', event)));
  for (const response of responses) {
    assert.equal(response.status, 202);
    assert.equal(await response.text(), '');
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  const result = await summary();
  assert.equal(result.totalViews, 24);
  assert.equal(result.totalClicks, 17);
  assert.equal(result.daily.length, 7);
  assert.deepEqual(result.daily.at(-1), {
    date: new Date().toISOString().slice(0, 10),
    pageviews: 24,
    clicks: 17,
  });
  assert.equal(result.topSites[0].id, site.id);
  assert.equal(result.topSites[0].clicks, 17);
  const stored = db.prepare('SELECT * FROM navigation_event_limits').all();
  assert.equal(stored.length, 1);
  assert.match(stored[0].ip_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(stored[0].ip_hash, await hash('203.0.113.21'));
  assert.ok(!JSON.stringify({ stored, result }).includes('203.0.113.21'));
  assert.deepEqual(Object.keys(stored[0]).sort(), ['count', 'ip_hash', 'reset']);
});

test('minute rate limit is atomic, expires, and rotates its salted identifier', async (t) => {
  const { request, db } = setup(t);
  let now = Math.floor(Date.now() / 60_000) * 60_000 + 1000;
  t.mock.method(Date, 'now', () => now);
  const responses = await Promise.all(
    Array.from({ length: 181 }, () => request(events, 'POST', { type: 'pageview' })),
  );
  assert.equal(responses.filter((response) => response.status === 202).length, 180);
  const rejected = responses.find((response) => response.status === 429);
  assert.ok(rejected);
  assert.equal(rejected.headers.get('retry-after'), '59');
  assert.equal(db.prepare('SELECT SUM(views) AS n FROM navigation_daily_views').get().n, 180);
  const firstHash = db.prepare('SELECT ip_hash FROM navigation_event_limits').get().ip_hash;
  now += 60_000;
  assert.equal((await request(events, 'POST', { type: 'pageview' })).status, 202);
  const limits = db.prepare('SELECT * FROM navigation_event_limits').all();
  assert.equal(limits.length, 1);
  assert.notEqual(limits[0].ip_hash, firstHash);
  assert.equal(limits[0].count, 1);
});

test('hidden, deleted and unknown sites cannot add clicks; historical clicks survive deletion', async (t) => {
  const { request, db, summary } = setup(t);
  assert.equal((await request(events, 'POST', { type: 'click', siteId: site.id })).status, 202);
  db.prepare(
    'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
  ).run(site.id, JSON.stringify({ ...site, hidden: true }), Date.now());
  assert.equal((await request(events, 'POST', { type: 'click', siteId: site.id })).status, 400);
  const hidden = await summary();
  assert.equal(hidden.hiddenSites, 1);
  assert.equal(hidden.publicSites, websiteCatalog.length - 1);
  assert.equal(hidden.topSites[0].hidden, true);
  db.prepare('UPDATE navigation_site_overrides SET deleted=1,data_json=NULL WHERE id=?').run(
    site.id,
  );
  assert.equal((await request(events, 'POST', { type: 'click', siteId: site.id })).status, 400);
  assert.equal(
    (await request(events, 'POST', { type: 'click', siteId: 'unknown-site' })).status,
    400,
  );
  const deleted = await summary();
  assert.equal(deleted.totalClicks, 1);
  assert.deepEqual(deleted.topSites[0], {
    id: site.id,
    title: '已删除网站',
    url: null,
    clicks: 1,
    hidden: false,
    deleted: true,
  });
});

test('a click uses one indexed lookup regardless of unrelated saved cards', async (t) => {
  const { request, db, queries } = setup(t);
  const insert = db.prepare(
    'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
  );
  for (const card of websiteCatalog) insert.run(card.id, JSON.stringify(card), Date.now());
  // Invalid unrelated metadata must not be read or parsed to validate this single click.
  insert.run('unrelated-site', '{}', Date.now());
  assert.equal((await request(events, 'POST', { type: 'click', siteId: site.id })).status, 202);
  const catalogQueries = queries.filter(({ sql }) => sql.includes('navigation_site_overrides'));
  assert.equal(catalogQueries.length, 1);
  const lookup = catalogQueries[0];
  assert.deepEqual(lookup.values, [site.id]);
  const plan = db.prepare('EXPLAIN QUERY PLAN ' + lookup.sql).all(...lookup.values);
  assert.equal(plan.length, 1);
  assert.match(plan[0].detail, /SEARCH navigation_site_overrides USING INDEX .+ \(id=\?\)/);
  assert.equal(db.prepare('SELECT SUM(clicks) AS n FROM navigation_daily_clicks').get().n, 1);
  queries.length = 0;
  assert.equal((await request(events, 'POST', { type: 'pageview' })).status, 202);
  assert.equal(queries.filter(({ sql }) => sql.includes('navigation_site_overrides')).length, 0);
});

test('unlisted tools reject new navigation clicks even when a legacy override is visible and retain historical statistics', async (t) => {
  const { request, db, summary } = setup(t);
  const today = new Date().toISOString().slice(0, 10);
  const legacyTools = [
    { id: 'tool-trade', title: '市集存档', url: '/market/' },
    { id: 'tool-atlas', title: '异界天赋', url: '/atlas/' },
    { id: 'tool-leveling', title: '开荒指南', url: '/poe2_leveling_guide.html' },
  ];
  for (const [position, tool] of legacyTools.entries()) {
    db.prepare(
      'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,7)',
    ).run(
      tool.id,
      JSON.stringify({
        title: tool.title,
        url: tool.url,
        description: '历史工具记录',
        language: 'zh-Hans',
        category: '本站工具',
        mark: '工',
        section: 'tools',
        position,
        hidden: false,
      }),
    );
    db.prepare('INSERT INTO navigation_daily_clicks(day,site_id,clicks) VALUES(?,?,4)').run(
      today,
      tool.id,
    );
    assert.equal((await request(events, 'POST', { type: 'click', siteId: tool.id })).status, 400);
  }
  const result = await summary();
  assert.equal(result.totalClicks, 12);
  assert.equal(result.hiddenSites, 3);
  assert.equal(result.publicSites, websiteCatalog.length);
  assert.ok(result.topSites.every((site) => site.hidden && !site.deleted && site.url));
});

test('UTC ranges exclude past and future rows, fill zero days and count pending recommendations', async (t) => {
  const { db, summary } = setup(t);
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const day = (offset) => new Date(today + offset * dayLength).toISOString().slice(0, 10);
  for (const [offset, views] of [
    [-30, 100],
    [-29, 20],
    [-6, 10],
    [0, 3],
    [1, 100],
  ]) {
    db.prepare('INSERT INTO navigation_daily_views(day,views) VALUES(?,?)').run(day(offset), views);
  }
  db.prepare('INSERT INTO navigation_daily_clicks(day,site_id,clicks) VALUES(?,?,?)').run(
    day(-6),
    site.id,
    5,
  );
  db.prepare(
    "INSERT INTO navigation_submissions(id,title,url,description,language,status,created_at) VALUES('pending','工具','https://example.com/','','en','pending',?)",
  ).run(Date.now());
  assert.equal((await summary(1)).totalViews, 3);
  const week = await summary(7);
  assert.equal(week.totalViews, 13);
  assert.equal(week.totalClicks, 5);
  assert.equal(week.daily[1].pageviews, 0);
  assert.equal(week.pendingSubmissions, 1);
  const month = await summary(30);
  assert.equal(month.totalViews, 33);
  assert.equal(month.startDate, day(-29));
});

test('analytics requires a valid admin session and a whitelisted range', async (t) => {
  const { request, db, login } = setup(t);
  const expiredToken = 'b'.repeat(64);
  db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').run(
    await hash(expiredToken),
    Date.now() - 1,
  );
  for (const cookie of [
    '',
    `poe2_admin_session=${'c'.repeat(64)}`,
    `poe2_admin_session=${expiredToken}`,
  ]) {
    const response = await request(analytics, 'GET', undefined, { headers: { cookie } });
    assert.equal(response.status, 403);
    assert.deepEqual(Object.keys(await response.json()), ['error']);
  }
  const cookie = await login();
  for (const query of ['days=0', 'days=365', 'days=07', 'days=7&days=30', 'days=1.0', 'days=-1']) {
    assert.equal(
      (await request(`${analytics}?${query}`, 'GET', undefined, { headers: { cookie } })).status,
      400,
    );
  }
  assert.equal((await request(analytics, 'POST', {}, { headers: { cookie } })).status, 405);
});

test('unconfigured statistics fail closed without recording an event', async (t) => {
  const { env, request, db } = setup(t);
  delete env.ADMIN_PASSWORD;
  assert.equal((await request(events, 'POST', { type: 'pageview' })).status, 503);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_event_limits').get().n, 0);
});

test('browser tracking is fire-and-forget, credential-free, minimal, and tolerates blocked fetch', async (t) => {
  const sent = [];
  t.mock.method(globalThis, 'fetch', (url, options) => {
    sent.push({ url, options });
    return Promise.resolve(new Response(null, { status: 202 }));
  });
  assert.equal(trackPageView(), undefined);
  assert.equal(trackSiteClick(site.id), undefined);
  assert.equal(trackSiteClick('custom:private'), undefined);
  assert.equal(sent.length, 2);
  assert.deepEqual(
    sent.map(({ options }) => JSON.parse(options.body)),
    [{ type: 'pageview' }, { type: 'click', siteId: site.id }],
  );
  for (const { url, options } of sent) {
    assert.equal(url, events);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.keepalive, true);
    assert.equal(options.method, 'POST');
  }
  globalThis.fetch.mock.mockImplementation(() => {
    throw new Error('blocked');
  });
  assert.doesNotThrow(() => trackPageView());
  globalThis.fetch.mock.mockImplementation(() => Promise.reject(new Error('offline')));
  assert.doesNotThrow(() => trackPageView());
  await new Promise((resolve) => setImmediate(resolve));
});

test('dashboard payload validation rejects unsafe URLs and inconsistent totals', async (t) => {
  const { request, summary } = setup(t);
  await request(events, 'POST', { type: 'click', siteId: site.id });
  const valid = await summary();
  assert.ok(analyticsSnapshot(valid));
  assert.equal(analyticsSnapshot({ ...valid, totalClicks: 999 }), null);
  assert.equal(
    analyticsSnapshot({
      ...valid,
      topSites: [{ ...valid.topSites[0], url: 'javascript:alert(1)' }],
    }),
    null,
  );
  assert.equal(analyticsSnapshot({ ...valid, daily: [] }), null);
  assert.equal(analyticsSnapshot({ ...valid, days: 365 }), null);
});
