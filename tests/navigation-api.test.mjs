import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import marketWorker from '../apps/market/server/market-worker.ts';
import { navigationApi } from '../apps/home/server/navigation-api.ts';
import { hash } from '../apps/market/server/auth.ts';

const origin = 'https://poe2.page';
const endpoint = '/market/api/navigation/submissions';
const sample = (suffix = '') => ({
  title: '我的 PoE 工具',
  url: `https://example.com/${suffix}`,
  description: '常用的装备查询网站',
  language: 'zh-Hans',
});

function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../apps/market/schema.sql', import.meta.url), 'utf8'));
  t.after(() => db.close());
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
          return statement.get(...this.values) ?? null;
        },
        async all() {
          return { results: statement.all(...this.values) };
        },
        async run() {
          const result = statement.run(...this.values);
          return { meta: { changes: result.changes } };
        },
      };
    },
  };
  const env = {
    DB,
    ADMIN_PASSWORD: 'navigation-unit-test-secret',
    ASSETS: { fetch: async () => new Response('asset') },
  };
  const request = (path = endpoint, method = 'GET', body, options = {}) => {
    const headers = new Headers({
      origin,
      'content-type': 'application/json',
      'cf-connecting-ip': '203.0.113.10',
      ...options.headers,
    });
    if (options.withoutOrigin) headers.delete('origin');
    const req = new Request(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return options.direct ? navigationApi(req, env) : marketWorker.fetch(req, env);
  };
  const login = async () => {
    const response = await request(
      '/market/login',
      'POST',
      'password=navigation-unit-test-secret',
      { headers: { 'content-type': 'application/x-www-form-urlencoded' } },
    );
    assert.equal(response.status, 303);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const inbox = async (cookie) => {
    const response = await request(endpoint, 'GET', undefined, {
      headers: { cookie: cookie ?? (await login()) },
    });
    assert.equal(response.status, 200);
    return (await response.json()).submissions;
  };
  return { db, env, request, login, inbox };
}

test('anonymous users submit only an isolated website record, and only admins can read it', async (t) => {
  const { db, request, login } = setup(t);
  const response = await request(endpoint, 'POST', sample());
  assert.equal(response.status, 202);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { accepted: true });
  assert.equal((await request()).status, 403);
  const cookie = await login();
  const list = await (await request(endpoint, 'GET', undefined, { headers: { cookie } })).json();
  assert.equal(list.submissions.length, 1);
  assert.equal(list.hasMore, false);
  const [record] = list.submissions;
  assert.deepEqual(Object.keys(record).sort(), [
    'createdAt',
    'description',
    'id',
    'language',
    'status',
    'title',
    'url',
  ]);
  assert.match(record.id, /^[\da-f-]{36}$/);
  assert.equal(record.status, 'pending');
  assert.equal(record.url, sample().url);
  assert.ok(Math.abs(record.createdAt - Date.now()) < 10000);
  const storedLimit = db.prepare('SELECT ip_hash FROM navigation_submission_limits').get();
  assert.match(storedLimit.ip_hash, /^[0-9a-f]{64}$/);
  assert.notEqual(storedLimit.ip_hash, await hash('203.0.113.10'));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archives').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_archives').get().n, 0);
});

test('all navigation writes require the exact Origin at both API and worker boundaries', async (t) => {
  const { request, login, db, inbox } = setup(t);
  const cookie = await login();
  assert.equal((await request(endpoint, 'POST', sample())).status, 202);
  const [{ id }] = await inbox(cookie);
  for (const direct of [false, true]) {
    for (const method of ['POST', 'PATCH', 'DELETE']) {
      const path = method === 'POST' ? endpoint : `${endpoint}/${id}`;
      const body =
        method === 'POST' ? sample() : method === 'PATCH' ? { status: 'reviewed' } : undefined;
      for (const badOrigin of ['https://evil.example', 'null', 'https://poe2.page.evil.example']) {
        assert.equal(
          (await request(path, method, body, { direct, headers: { cookie, origin: badOrigin } }))
            .status,
          403,
        );
      }
      assert.equal(
        (await request(path, method, body, { direct, headers: { cookie }, withoutOrigin: true }))
          .status,
        403,
      );
    }
  }
  assert.equal(db.prepare('SELECT status FROM navigation_submissions').get().status, 'pending');
});

test('anonymous, forged and expired sessions cannot inspect or mutate the inbox', async (t) => {
  const { request, db, inbox } = setup(t);
  assert.equal((await request(endpoint, 'POST', sample())).status, 202);
  const [{ id }] = await inbox();
  const expiredToken = 'a'.repeat(64);
  db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').run(
    await hash(expiredToken),
    Date.now() - 1000,
  );
  for (const cookie of ['', `market_session=${'b'.repeat(64)}`, `market_session=${expiredToken}`]) {
    for (const [path, method, body] of [
      [endpoint, 'GET'],
      [`${endpoint}/${id}`, 'PATCH', { status: 'reviewed' }],
      [`${endpoint}/${id}`, 'DELETE'],
    ]) {
      const response = await request(path, method, body, { headers: { cookie } });
      assert.equal(response.status, 403);
      assert.deepEqual(Object.keys(await response.json()), ['error']);
    }
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 1);
});

test('unsafe destinations, credentials and local/private IP spellings are rejected', async (t) => {
  const { request, db } = setup(t);
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,test',
    'file:///etc/passwd',
    '//example.com/',
    'https://user:password@example.com/',
    'https://user@example.com/',
    'http://localhost/',
    'http://localhost./',
    'http://test.localhost/',
    'http://server.local/',
    'http://router/',
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://0x7f000001/',
    'http://0177.0.0.1/',
    'http://0.0.0.0/',
    'http://10.1.2.3/',
    'http://172.16.0.1/',
    'http://192.168.1.1/',
    'http://169.254.169.254/',
    'http://100.64.0.1/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fc00::1]/',
    'http://[fe80::1]/',
    'http://[ff02::1]/',
    'https://exam\nple.com/',
  ]) {
    assert.equal((await request(endpoint, 'POST', { ...sample(), url })).status, 400, url);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 0);
});

test('public URLs normalize and language codes are accepted without fetching destinations', async (t) => {
  const { request, login } = setup(t);
  for (const [index, language] of ['zh-Hant', 'zh-Hans', 'en', 'all'].entries()) {
    assert.equal(
      (await request(endpoint, 'POST', { ...sample(String(index)), language })).status,
      202,
    );
  }
  const response = await request(endpoint, 'POST', {
    ...sample(),
    title: '  装备工具  ',
    url: 'HTTPS://Example.COM.:443/search?q=ring#results',
  });
  assert.equal(response.status, 202);
  const cookie = await login();
  const result = await (await request(endpoint, 'GET', undefined, { headers: { cookie } })).json();
  assert.ok(
    result.submissions.some(
      (entry) =>
        entry.url === 'https://example.com/search?q=ring#results' && entry.title === '装备工具',
    ),
  );
});

test('only expected website fields are stored and malformed or oversized requests are refused', async (t) => {
  const { request, db } = setup(t);
  for (const body of [
    '{',
    [],
    null,
    { ...sample(), title: '' },
    { ...sample(), title: 'x'.repeat(61) },
    { ...sample(), description: 'x'.repeat(161) },
    { ...sample(), language: 'fr' },
    { ...sample(), favorites: ['private-list'] },
    { ...sample(), url: 'https://example.com/' + 'x'.repeat(2048) },
    { ...sample(), title: 'unsafe\u0000title' },
  ])
    assert.equal((await request(endpoint, 'POST', body)).status, 400);
  assert.equal(
    (await request(endpoint, 'POST', sample(), { headers: { 'content-type': 'text/plain' } }))
      .status,
    415,
  );
  assert.equal((await request(endpoint, 'POST', 'x'.repeat(4097))).status, 413);
  assert.equal((await request(endpoint, 'POST', '好'.repeat(1400))).status, 413);
  assert.equal(
    (await request(endpoint, 'POST', '{}', { headers: { 'content-length': '5000' } })).status,
    413,
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 0);
});

test('repeated URLs are private, deduplicated for one hour and never overwrite an earlier submission', async (t) => {
  const { db, request, inbox, login } = setup(t);
  const first = await request(endpoint, 'POST', sample());
  assert.equal(first.status, 202);
  assert.deepEqual(await first.json(), { accepted: true });
  const cookie = await login();
  const [{ id }] = await inbox(cookie);
  const repeat = await request(
    endpoint,
    'POST',
    { ...sample(), title: 'replacement' },
    {
      headers: { 'cf-connecting-ip': '203.0.113.11' },
    },
  );
  assert.equal(repeat.status, 202);
  assert.deepEqual(await repeat.json(), { accepted: true });
  const deduplicated = await inbox(cookie);
  assert.equal(deduplicated.length, 1);
  assert.equal(deduplicated[0].id, id);
  assert.equal(db.prepare('SELECT title FROM navigation_submissions').get().title, sample().title);
  db.prepare('UPDATE navigation_submissions SET created_at=?').run(Date.now() - 3600001);
  assert.equal((await request(endpoint, 'POST', sample())).status, 202);
  assert.equal((await inbox(cookie)).length, 2);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 2);
});

test('atomic rate limits allow twenty hourly attempts per IP, clean expired buckets and recover', async (t) => {
  const { db, request } = setup(t);
  const responses = await Promise.all(
    Array.from({ length: 25 }, (_, i) => request(endpoint, 'POST', sample(String(i)))),
  );
  assert.equal(responses.filter((response) => response.status === 202).length, 20);
  assert.equal(responses.filter((response) => response.status === 429).length, 5);
  assert.equal(
    responses.find((response) => response.status === 429).headers.get('retry-after'),
    '3600',
  );
  assert.equal(db.prepare('SELECT count FROM navigation_submission_limits').get().count, 20);
  assert.equal(
    (
      await request(endpoint, 'POST', sample('other-ip'), {
        headers: { 'cf-connecting-ip': '203.0.113.11' },
      })
    ).status,
    202,
  );
  db.prepare('UPDATE navigation_submission_limits SET reset=?').run(Date.now() - 1);
  assert.equal((await request(endpoint, 'POST', sample('new-hour'))).status, 202);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submission_limits').get().n, 1);
  assert.equal(db.prepare('SELECT count FROM navigation_submission_limits').get().count, 1);
});

test('concurrent identical submissions create only one inbox entry', async (t) => {
  const { request, db } = setup(t);
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => request(endpoint, 'POST', sample())),
  );
  for (const response of responses) {
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { accepted: true });
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 1);
});

test('admins can paginate, filter, review and delete without mutating public market or atlas archives', async (t) => {
  const { request, login, db } = setup(t);
  db.prepare('INSERT INTO archives(id,title,data,updated_at) VALUES(?,?,?,?)').run(
    'keep-market',
    'keep',
    '{}',
    1,
  );
  db.prepare('INSERT INTO atlas_archives(id,data,updated_at) VALUES(?,?,?)').run(
    'keep-atlas',
    '{}',
    1,
  );
  for (let i = 0; i < 4; i++)
    assert.equal((await request(endpoint, 'POST', sample(String(i)))).status, 202);
  const cookie = await login();
  const adminRequest = (path, method = 'GET', body) =>
    request(path, method, body, { headers: { cookie } });
  const page1 = await (await adminRequest(endpoint + '?limit=2')).json();
  const page2 = await (await adminRequest(endpoint + '?limit=2&offset=2')).json();
  const ids = [...page1.submissions, ...page2.submissions].map((item) => item.id);
  assert.equal(page1.hasMore, true);
  assert.equal(page2.hasMore, false);
  assert.equal(
    new Set([...page1.submissions, ...page2.submissions].map((item) => item.id)).size,
    4,
  );
  for (const status of ['reviewed', 'dismissed', 'pending', 'reviewed']) {
    const response = await adminRequest(`${endpoint}/${ids[0]}`, 'PATCH', { status });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).submission.status, status);
  }
  const reviewed = await (await adminRequest(endpoint + '?status=reviewed')).json();
  assert.deepEqual(
    reviewed.submissions.map((record) => record.id),
    [ids[0]],
  );
  assert.equal((await adminRequest(`${endpoint}/${ids[0]}`, 'DELETE')).status, 200);
  assert.equal((await adminRequest(`${endpoint}/${ids[0]}`, 'DELETE')).status, 404);
  assert.equal(
    (await adminRequest(`${endpoint}/${ids[0]}`, 'PATCH', { status: 'pending' })).status,
    404,
  );
  assert.equal(db.prepare('SELECT id FROM archives').get().id, 'keep-market');
  assert.equal(db.prepare('SELECT id FROM atlas_archives').get().id, 'keep-atlas');
});

test('invalid admin parameters and SQL-shaped data cannot alter other records or tables', async (t) => {
  const { request, login, db, inbox } = setup(t);
  const title = "'); DROP TABLE archives; --";
  assert.equal((await request(endpoint, 'POST', { ...sample(), title })).status, 202);
  assert.equal(db.prepare('SELECT title FROM navigation_submissions').get().title, title);
  const cookie = await login();
  const [{ id }] = await inbox(cookie);
  const adminRequest = (path, method = 'GET', body) =>
    request(path, method, body, { headers: { cookie } });
  for (const query of [
    '?limit=0',
    '?limit=51',
    '?limit=foo',
    '?offset=-1',
    '?offset=9007199254740992',
    '?status=unknown',
    '?status=pending%27%20OR%201=1',
  ])
    assert.equal((await adminRequest(endpoint + query)).status, 400);
  for (const body of [{ status: 'published' }, { status: 'reviewed', title: 'overwrite' }, {}, []])
    assert.equal((await adminRequest(`${endpoint}/${id}`, 'PATCH', body)).status, 400);
  assert.equal((await adminRequest(`${endpoint}/invalid-id`, 'DELETE')).status, 400);
  assert.equal((await adminRequest(endpoint, 'PUT', {})).status, 405);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM archives').get().n, 0);
});

test('the additive migration is repeatable on an existing database without touching saved data', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(
      "CREATE TABLE archives(id TEXT PRIMARY KEY, data TEXT); INSERT INTO archives VALUES('existing','saved');",
    );
    const migration = readFileSync(
      new URL('../migrations/0001-navigation-submissions.sql', import.meta.url),
      'utf8',
    );
    db.exec(migration);
    db.exec(migration);
    assert.equal(db.prepare('SELECT data FROM archives').get().data, 'saved');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 0);
  } finally {
    db.close();
  }
});
