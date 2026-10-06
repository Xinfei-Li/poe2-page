import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../apps/market/server/market-worker.ts';
import {
  navigationCatalogApi,
  readNavigationSite,
} from '../apps/home/server/navigation-catalog-api.ts';
import { websiteCatalog } from '../apps/home/data/navigation.ts';
import {
  catalogInput,
  catalogSite,
  catalogWebsiteUrl,
  compareCatalogSites,
} from '../apps/home/shared/navigation-catalog.ts';
import { hash } from '../apps/market/server/auth.ts';

const origin = 'https://poe2.page';
const collection = '/market/api/navigation/sites';
const publicPath = '/market/api/navigation/catalog';
const input = (name = 'new') => ({
  title: `网站 ${name}`,
  url: `https://example.com/${name}`,
  description: '公共导航卡片',
  language: 'zh-Hans',
  category: '工具',
  mark: '新',
  authorLabel: '个人站 · 测试',
  features: ['查询', '分享'],
  artwork: 'trade',
  section: 'websites',
  position: 20,
  hidden: false,
});
const payload = ({ id: _id, ...site }) => site;

function setup(t) {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../apps/market/schema.sql', import.meta.url), 'utf8'));
  t.after(() => sql.close());
  const state = { failBatchAt: -1, beforeBatch: null, batchCalls: 0 };
  const DB = {
    prepare(query) {
      const statement = sql.prepare(query);
      return {
        values: [],
        bind(...values) {
          this.values = values;
          return this;
        },
        async first() {
          return statement.get(...this.values) ?? null;
        },
        async all() {
          return { results: statement.all(...this.values) };
        },
        async run() {
          return { meta: { changes: statement.run(...this.values).changes } };
        },
        async runBatch() {
          return query.startsWith('SELECT ')
            ? { meta: { changes: 0 }, results: statement.all(...this.values) }
            : this.run();
        },
      };
    },
    async batch(statements) {
      state.batchCalls++;
      if (state.beforeBatch) await state.beforeBatch();
      sql.exec('BEGIN');
      try {
        const results = [];
        for (const [index, statement] of statements.entries()) {
          if (index === state.failBatchAt) throw new Error('Synthetic mid-batch failure');
          results.push(await statement.runBatch());
        }
        sql.exec('COMMIT');
        return results;
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const env = {
    DB,
    ADMIN_PASSWORD: 'catalog-unit-test',
    ASSETS: { fetch: async () => new Response('asset') },
  };
  const request = (path, method = 'GET', body, options = {}) => {
    const headers = new Headers({ origin, 'content-type': 'application/json', ...options.headers });
    if (options.withoutOrigin) headers.delete('origin');
    const req = new Request(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return options.direct ? navigationCatalogApi(req, env) : worker.fetch(req, env);
  };
  const login = async () => {
    const result = await request('/market/login', 'POST', 'password=catalog-unit-test', {
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    assert.equal(result.status, 303);
    const cookie = result.headers.get('set-cookie').split(';')[0];
    return (path = collection, method = 'GET', body, options = {}) =>
      request(path, method, body, { ...options, headers: { cookie, ...options.headers } });
  };
  return { sql, env, state, request, login };
}

test('public catalog exposes the shared nineteen defaults without creating overrides', async (t) => {
  const { request, sql } = setup(t);
  const response = await request(publicPath);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { sites } = await response.json();
  assert.equal(sites.length, 19);
  assert.deepEqual(sites, [...websiteCatalog].sort(compareCatalogSites));
  assert.ok(sites.every((site) => catalogSite(site) && !site.hidden));
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
});

test('single-site lookup preserves defaults, saved metadata, hidden cards and tombstones', async (t) => {
  const { sql, env } = setup(t);
  const seed = websiteCatalog[0];
  assert.deepEqual(await readNavigationSite(env, seed.id), seed);
  const saved = { ...seed, title: '站长修改的标题', hidden: true };
  const added = { id: `site:${crypto.randomUUID()}`, ...input('lookup') };
  const insert = sql.prepare(
    'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
  );
  for (const site of [saved, added]) {
    insert.run(site.id, JSON.stringify(payload(site)), Date.now());
    assert.deepEqual(await readNavigationSite(env, site.id), site);
  }
  sql.prepare('UPDATE navigation_site_overrides SET deleted=1,data_json=NULL').run();
  assert.equal(await readNavigationSite(env, seed.id), null);
  assert.equal(await readNavigationSite(env, added.id), null);
  assert.equal(await readNavigationSite(env, 'unknown-site'), null);
  assert.equal(await readNavigationSite(env, "' OR 1=1 --"), null);
});

test('single-site lookup validates saved data without falling back to a default card', async (t) => {
  const { sql, env } = setup(t);
  const seed = websiteCatalog[0];
  sql
    .prepare(
      'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
    )
    .run(seed.id, JSON.stringify({ ...payload(seed), url: 'javascript:alert(1)' }), Date.now());
  await assert.rejects(readNavigationSite(env, seed.id), /Invalid saved navigation catalog/);
});

test('catalog management rejects anonymous, forged and expired sessions on every method', async (t) => {
  const { request, sql } = setup(t);
  const expired = 'a'.repeat(64);
  sql
    .prepare('INSERT INTO sessions(token,expires) VALUES(?,?)')
    .run(await hash(expired), Date.now() - 1);
  for (const cookie of ['', `market_session=${expired}`, `market_session=${'b'.repeat(64)}`]) {
    for (const [path, method, body] of [
      [collection, 'GET'],
      [collection, 'POST', input()],
      [`${collection}/tool-trade`, 'PUT', input()],
      [`${collection}/tool-trade`, 'DELETE'],
      [`${collection}/reorder`, 'POST', { ids: websiteCatalog.map((site) => site.id) }],
    ]) {
      const response = await request(path, method, body, { headers: { cookie } });
      assert.equal(response.status, 403);
      assert.deepEqual(Object.keys(await response.json()), ['error']);
    }
  }
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
});

test('all catalog writes verify Origin at the worker and direct API boundaries', async (t) => {
  const { login, sql } = setup(t);
  const adminRequest = await login();
  for (const direct of [true, false]) {
    for (const [path, method, body] of [
      [collection, 'POST', input()],
      [`${collection}/tool-trade`, 'PUT', input()],
      [`${collection}/tool-trade`, 'DELETE'],
      [`${collection}/reorder`, 'POST', { ids: websiteCatalog.map((site) => site.id) }],
    ]) {
      for (const source of ['https://evil.example', 'https://poe2.page.evil.example', 'null'])
        assert.equal(
          (await adminRequest(path, method, body, { direct, headers: { origin: source } })).status,
          403,
        );
      assert.equal(
        (await adminRequest(path, method, body, { direct, withoutOrigin: true })).status,
        403,
      );
    }
  }
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
});

test('admins create, edit and hide a public card while private archives and submissions remain unchanged', async (t) => {
  const { login, request, sql } = setup(t);
  sql
    .prepare('INSERT INTO archives(id,title,data,updated_at) VALUES(?,?,?,?)')
    .run('market', 'keep', '{}', 1);
  sql.prepare('INSERT INTO atlas_archives(id,data,updated_at) VALUES(?,?,?)').run('atlas', '{}', 1);
  const adminRequest = await login();
  const created = await adminRequest(collection, 'POST', input());
  assert.equal(created.status, 201);
  const { site } = await created.json();
  assert.match(site.id, /^site:[0-9a-f-]{36}$/);
  assert.deepEqual(payload(site), input());
  assert.ok((await (await request(publicPath)).json()).sites.some((entry) => entry.id === site.id));
  const edited = {
    ...input(),
    title: '新的卡片',
    language: 'all',
    artwork: 'atlas',
    features: ['新特色'],
    hidden: true,
  };
  assert.equal(
    (await adminRequest(`${collection}/${encodeURIComponent(site.id)}`, 'PUT', edited)).status,
    200,
  );
  assert.ok(
    !(await (await request(publicPath)).json()).sites.some((entry) => entry.id === site.id),
  );
  const saved = (await (await adminRequest()).json()).sites.find((entry) => entry.id === site.id);
  assert.deepEqual(payload(saved), edited);
  assert.equal(
    (await adminRequest(`${collection}/${site.id}`, 'PUT', { ...edited, hidden: false })).status,
    200,
  );
  assert.ok((await (await request(publicPath)).json()).sites.some((entry) => entry.id === site.id));
  assert.equal(sql.prepare('SELECT id FROM archives').get().id, 'market');
  assert.equal(sql.prepare('SELECT id FROM atlas_archives').get().id, 'atlas');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 0);
});

test('default edits, hidden cards and deletion tombstones survive a fresh module load', async (t) => {
  const { login, request, env, sql } = setup(t);
  const adminRequest = await login();
  const editedId = 'poe2-official';
  const defaultEdited = websiteCatalog.find((site) => site.id === editedId);
  const edit = { ...payload(defaultEdited), title: '站长的版本', hidden: true };
  assert.equal((await adminRequest(`${collection}/${editedId}`, 'PUT', edit)).status, 200);
  assert.equal((await adminRequest(`${collection}/tool-trade`, 'DELETE')).status, 200);
  assert.equal(
    (
      await adminRequest(
        `${collection}/tool-trade`,
        'PUT',
        payload(websiteCatalog.find((site) => site.id === 'tool-trade')),
      )
    ).status,
    404,
  );
  const fresh = await import(
    `../apps/home/server/navigation-catalog-api.ts?deployment=${crypto.randomUUID()}`
  );
  const publicResponse = await fresh.navigationCatalogApi(new Request(origin + publicPath), env);
  const published = (await publicResponse.json()).sites;
  assert.ok(!published.some((site) => [editedId, 'tool-trade'].includes(site.id)));
  const saved = (await (await adminRequest()).json()).sites.find((site) => site.id === editedId);
  assert.equal(saved.title, '站长的版本');
  assert.equal(saved.hidden, true);
  assert.equal(
    sql.prepare('SELECT deleted FROM navigation_site_overrides WHERE id=?').get('tool-trade')
      .deleted,
    1,
  );
  assert.equal((await request(publicPath)).status, 200);
});

test('safe relative tool URLs normalize without allowing origin escape, script URLs or private hosts', async (t) => {
  const { login, sql } = setup(t);
  const adminRequest = await login();
  for (const url of [
    '//evil.example/',
    '/\\evil.example',
    '/%5c%5cevil.example/',
    '/%2F%2Fevil.example/',
    '/a/..//evil.example/',
    '/go\nod',
    '/%00bad',
    'javascript:alert(1)',
    'data:text/html,test',
    'https://user:pass@example.com',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://[::1]/',
  ])
    assert.equal((await adminRequest(collection, 'POST', { ...input(), url })).status, 400, url);
  const good = await adminRequest(collection, 'POST', {
    ...input(),
    url: '/tools/../new-tool/?q=a%20b#help',
    section: 'tools',
  });
  assert.equal(good.status, 201);
  assert.equal((await good.json()).site.url, '/new-tool/?q=a%20b#help');
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 1);
});

test('normalized URL duplicates are conflicts for both defaults and concurrent new cards', async (t) => {
  const { login, sql } = setup(t);
  const adminRequest = await login();
  const duplicateDefault = { ...input(), url: 'HTTPS://POE2DB.TW:443/cn/' };
  assert.equal((await adminRequest(collection, 'POST', duplicateDefault)).status, 409);
  const responses = await Promise.all([
    adminRequest(collection, 'POST', input()),
    adminRequest(collection, 'POST', {
      ...input(),
      url: 'HTTPS://EXAMPLE.COM:443/new',
      title: '第二个编辑器',
    }),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 1);
  assert.equal(
    (await adminRequest(`${collection}/tool-trade`, 'PUT', duplicateDefault)).status,
    409,
  );
});

test('card input limits, exact fields and bounded JSON reject malformed admin requests', async (t) => {
  const { login, sql } = setup(t);
  const adminRequest = await login();
  for (const body of [
    null,
    [],
    '{',
    { ...input(), id: 'chosen-id' },
    { ...input(), favorites: [] },
    { ...input(), title: 'x'.repeat(61) },
    { ...input(), description: 'x'.repeat(161) },
    { ...input(), category: 'x'.repeat(41) },
    { ...input(), mark: 'x'.repeat(9) },
    { ...input(), authorLabel: 'x'.repeat(61) },
    { ...input(), features: Array(7).fill('feature') },
    { ...input(), features: ['x'.repeat(51)] },
    { ...input(), features: [42] },
    { ...input(), artwork: 'external-svg' },
    { ...input(), hidden: 'false' },
    { ...input(), position: -1 },
    { ...input(), position: 1.5 },
    { ...input(), position: 1000001 },
    { ...input(), language: 'fr' },
    { ...input(), section: 'favorites' },
    { ...input(), section: ['websites'] },
    { ...input(), url: `https://example.com/${'好'.repeat(300)}` },
  ])
    assert.equal((await adminRequest(collection, 'POST', body)).status, 400);
  assert.equal(
    (await adminRequest(collection, 'POST', input(), { headers: { 'content-type': 'text/plain' } }))
      .status,
    415,
  );
  assert.equal((await adminRequest(collection, 'POST', 'x'.repeat(8193))).status, 413);
  assert.equal(
    (await adminRequest(`${collection}/reorder`, 'POST', 'x'.repeat(40961))).status,
    413,
  );
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
});

test('reorder persists all cards atomically, retains sections and preserves hidden cards', async (t) => {
  const { login, request, state } = setup(t);
  const adminRequest = await login();
  const hidden = { ...payload(websiteCatalog[0]), hidden: true };
  await adminRequest(`${collection}/${websiteCatalog[0].id}`, 'PUT', hidden);
  const before = (await (await adminRequest()).json()).sites;
  const ids = before.map((site) => site.id).reverse();
  const response = await adminRequest(`${collection}/reorder`, 'POST', { ids });
  assert.equal(response.status, 200);
  assert.equal(state.batchCalls, 1);
  const { sites } = await response.json();
  assert.deepEqual(sites, [...sites].sort(compareCatalogSites));
  for (const site of sites) assert.equal(site.position, ids.indexOf(site.id));
  for (const site of sites)
    assert.equal(site.section, before.find((original) => original.id === site.id).section);
  assert.equal(sites.find((site) => site.id === websiteCatalog[0].id).hidden, true);
  assert.deepEqual((await (await adminRequest()).json()).sites, sites);
  assert.equal((await (await request(publicPath)).json()).sites.length, 18);
});

test('reorder rejects missing, unknown or repeated ids without making partial changes', async (t) => {
  const { login, sql, state } = setup(t);
  const adminRequest = await login();
  const ids = websiteCatalog.map((site) => site.id);
  for (const [body, status] of [
    [{ ids: ids.slice(1) }, 409],
    [{ ids: [...ids.slice(1), 'unknown-site'] }, 409],
    [{ ids: [...ids.slice(1), ids[1]] }, 400],
    [{ ids, other: true }, 400],
    [{ ids: 'all' }, 400],
  ])
    assert.equal((await adminRequest(`${collection}/reorder`, 'POST', body)).status, status);
  assert.equal(state.batchCalls, 0);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
  state.failBatchAt = 1;
  assert.equal(
    (await adminRequest(`${collection}/reorder`, 'POST', { ids: [...ids].reverse() })).status,
    503,
  );
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
});

test('reorder detects a concurrent new card and does not overwrite concurrent metadata edits', async (t) => {
  const { login, sql, state } = setup(t);
  const adminRequest = await login();
  const ids = websiteCatalog.map((site) => site.id).reverse();
  const original = websiteCatalog[0];
  state.beforeBatch = () =>
    sql
      .prepare(
        'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
      )
      .run(
        original.id,
        JSON.stringify({ ...payload(original), title: '另一个编辑器保存的标题' }),
        Date.now(),
      );
  assert.equal((await adminRequest(`${collection}/reorder`, 'POST', { ids })).status, 200);
  const saved = (await (await adminRequest()).json()).sites.find((site) => site.id === original.id);
  assert.equal(saved.title, '另一个编辑器保存的标题');
  assert.equal(saved.position, ids.indexOf(original.id));
  const rowsBefore = sql.prepare('SELECT * FROM navigation_site_overrides ORDER BY id').all();
  state.beforeBatch = () =>
    sql
      .prepare(
        'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
      )
      .run(`site:${crypto.randomUUID()}`, JSON.stringify(input('concurrent')), Date.now());
  assert.equal(
    (await adminRequest(`${collection}/reorder`, 'POST', { ids: [...ids].reverse() })).status,
    409,
  );
  for (const before of rowsBefore)
    assert.deepEqual(
      sql.prepare('SELECT * FROM navigation_site_overrides WHERE id=?').get(before.id),
      before,
    );
});

test('the five hundred site cap also holds for concurrent creates and tombstones free capacity', async (t) => {
  const { login, sql, request } = setup(t);
  const adminRequest = await login();
  const insert = sql.prepare(
    'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,?,0,?)',
  );
  for (let index = 0; index < 480; index++)
    insert.run(`site:${crypto.randomUUID()}`, JSON.stringify(input(`bulk-${index}`)), Date.now());
  const responses = await Promise.all([
    adminRequest(collection, 'POST', input('last-a')),
    adminRequest(collection, 'POST', input('last-b')),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  assert.equal((await (await request(publicPath)).json()).sites.length, 500);
  assert.equal((await adminRequest(`${collection}/tool-trade`, 'DELETE')).status, 200);
  assert.equal((await adminRequest(collection, 'POST', input('replacement'))).status, 201);
  assert.equal((await (await request(publicPath)).json()).sites.length, 500);
  const ids = (await (await adminRequest()).json()).sites.map((site) => site.id).reverse();
  const reordered = await adminRequest(`${collection}/reorder`, 'POST', { ids });
  assert.equal(reordered.status, 200);
  const sites = (await reordered.json()).sites;
  assert.equal(sites.length, 500);
  for (const site of sites) assert.equal(site.position, ids.indexOf(site.id));
});

test('deleting a new card keeps a tombstone, frees its URL, and cannot modify unknown ids', async (t) => {
  const { login, sql } = setup(t);
  const adminRequest = await login();
  const { site } = await (await adminRequest(collection, 'POST', input())).json();
  assert.equal((await adminRequest(`${collection}/${site.id}`, 'DELETE')).status, 200);
  assert.equal(
    sql.prepare('SELECT deleted FROM navigation_site_overrides WHERE id=?').get(site.id).deleted,
    1,
  );
  assert.equal((await adminRequest(`${collection}/${site.id}`, 'DELETE')).status, 404);
  assert.equal((await adminRequest(`${collection}/${site.id}`, 'PUT', input())).status, 404);
  assert.equal((await adminRequest(`${collection}/unknown`, 'PUT', input())).status, 404);
  assert.equal((await adminRequest(collection, 'POST', input())).status, 201);
});

test('shared schema rejects invalid response ids and only yields safe normalized cards', () => {
  const site = catalogSite({
    id: 'site:12345678-1234-1234-1234-123456789012',
    ...input(),
    title: '  标题  ',
  });
  assert.equal(site.title, '标题');
  assert.equal(catalogSite({ ...site, id: 'custom:personal' }), null);
  assert.equal(catalogSite({ ...site, id: '../escape' }), null);
  assert.equal(catalogSite({ ...site, url: 'javascript:alert(1)' }), null);
  assert.equal(catalogInput({ ...input(), id: 'not-input' }), null);
  assert.equal(catalogWebsiteUrl('/%2f%2fexternal.example'), null);
});

test('the catalog migration is additive and repeatable without changing saved user data', () => {
  const sql = new DatabaseSync(':memory:');
  try {
    sql.exec(
      "CREATE TABLE archives(id TEXT PRIMARY KEY,data TEXT); INSERT INTO archives VALUES('existing','saved');",
    );
    const migration = readFileSync(
      new URL('../migrations/0002-navigation-catalog.sql', import.meta.url),
      'utf8',
    );
    sql.exec(migration);
    sql.exec(migration);
    assert.equal(sql.prepare('SELECT data FROM archives').get().data, 'saved');
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM navigation_site_overrides').get().n, 0);
  } finally {
    sql.close();
  }
});
