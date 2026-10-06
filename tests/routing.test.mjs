import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker.ts';
import { hash } from '../apps/market/server/auth.ts';
import { returnPath } from '../apps/market/server/views/login-page.ts';
const env = {
  ASSETS: {
    fetch: async (request) =>
      new Response(new URL(request.url).pathname, { headers: { 'content-type': 'text/plain' } }),
  },
};
const request = (path, options) =>
  worker.fetch(new Request('https://poe2.page' + path, options), env);
test('homepage and guide assets are independent of the market bundle', async () => {
  for (const [url, asset] of [
    ['/', '/index.html'],
    ['/poe2_act1_guide.html', '/poe2_act1_guide.html'],
    ['/assets/progress.js', '/assets/progress.js'],
    ['/market/', '/_market/index.html'],
    ['/market/editor', '/_market/index.html'],
    ['/atlas/', '/_market/index.html'],
    ['/atlas/editor/', '/_market/atlas/index.html'],
    ['/market/assets/app.js', '/_market/assets/app.js'],
    ['/atlas/plan.js', '/_market/atlas/plan.js'],
  ])
    assert.equal(await (await request(url)).text(), asset);
});

test('the separate navigation admin page requires a valid session before serving its application', async (t) => {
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
        async run() {
          return statement.run(...this.values);
        },
      };
    },
  };
  const protectedEnv = { ...env, DB, ADMIN_PASSWORD: 'route-test-password' };
  const path = '/admin';
  const expiredToken = 'b'.repeat(64);
  db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').run(
    await hash(expiredToken),
    Date.now() - 1,
  );
  for (const cookie of ['', `market_session=${'a'.repeat(64)}`, `market_session=${expiredToken}`]) {
    for (const method of ['GET', 'HEAD']) {
      const response = await worker.fetch(
        new Request('https://poe2.page' + path, { method, headers: { cookie } }),
        protectedEnv,
      );
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/market/login?next=/admin');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(await response.text(), '');
    }
  }
  const login = await worker.fetch(
    new Request('https://poe2.page/market/login', {
      method: 'POST',
      headers: {
        origin: 'https://poe2.page',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'password=route-test-password&next=%2Fadmin',
    }),
    protectedEnv,
  );
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), path);
  const cookies = login.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.match(
    cookies[0],
    /^market_session=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/,
  );
  assert.equal(
    cookies[1],
    'market_session=; Path=/market; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
  );
  const cookie = login.headers.get('set-cookie').split(';')[0];
  for (const environment of [protectedEnv, { ...protectedEnv, APP_ENV: 'preview' }]) {
    const response = await worker.fetch(
      new Request('https://poe2.page' + path, { headers: { cookie } }),
      environment,
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), '/index.html');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(response.headers.get('x-poe2-environment'), environment.APP_ENV ?? null);
  }
  const publicMarket = await worker.fetch(new Request('https://poe2.page/market/'), protectedEnv);
  assert.equal(publicMarket.status, 200);
  assert.equal(await publicMarket.text(), '/_market/index.html');
  const api = await worker.fetch(
    new Request('https://poe2.page/market/api/navigation/submissions'),
    protectedEnv,
  );
  assert.equal(api.status, 403);
  assert.equal(api.headers.get('location'), null);
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    const response = await worker.fetch(
      new Request('https://poe2.page' + path, { method, headers: { cookie } }),
      protectedEnv,
    );
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
  }
  const legacyToken = 'c'.repeat(64);
  db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').run(
    await hash(legacyToken),
    Date.now() + 60_000,
  );
  const bothCookies = `market_session=${legacyToken}; ${cookie}`;
  const ambiguous = await worker.fetch(
    new Request('https://poe2.page/admin', { headers: { cookie: bothCookies } }),
    protectedEnv,
  );
  assert.equal(ambiguous.status, 303);
  assert.equal(ambiguous.headers.get('location'), '/market/login?next=/admin');
  const logout = await worker.fetch(
    new Request('https://poe2.page/market/logout?next=/admin', {
      method: 'POST',
      headers: { origin: 'https://poe2.page', cookie: bothCookies },
    }),
    protectedEnv,
  );
  assert.equal(logout.status, 303);
  assert.deepEqual(logout.headers.getSetCookie(), [
    'market_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
    'market_session=; Path=/market; HttpOnly; Secure; SameSite=Strict; Max-Age=0',
  ]);
  assert.equal(logout.headers.get('cache-control'), 'no-store');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);
  assert.equal(
    (
      await worker.fetch(
        new Request('https://poe2.page/admin', { headers: { cookie } }),
        protectedEnv,
      )
    ).status,
    303,
  );
});

test('private navigation redirects retain preview isolation and authentication failures never serve the page', async () => {
  const path = 'https://preview.poe2.page/admin';
  const preview = await worker.fetch(new Request(path), { ...env, APP_ENV: 'preview' });
  assert.equal(preview.status, 303);
  assert.equal(preview.headers.get('x-poe2-environment'), 'preview');
  assert.equal(preview.headers.get('location'), '/market/login?next=/admin');
  const unavailable = await worker.fetch(
    new Request(path, { headers: { cookie: `market_session=${'a'.repeat(64)}` } }),
    {
      ...env,
      DB: {
        prepare() {
          throw new Error('Synthetic database outage');
        },
      },
    },
  );
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('cache-control'), 'no-store');
  assert.equal(unavailable.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.doesNotMatch(await unavailable.text(), /index\.html|Synthetic database outage/);
});
test('legacy admin links canonicalize before authentication and login destinations are a strict whitelist', async () => {
  for (const path of ['/market/navigation-admin', '/market/navigation-admin/', '/admin/']) {
    for (const method of ['GET', 'HEAD']) {
      const response = await request(path + '?next=https://evil.example', { method });
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/admin');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal(await response.text(), '');
    }
    assert.equal((await request(path, { method: 'POST' })).status, 405);
  }
  assert.equal(returnPath('/admin'), '/admin');
  assert.equal(returnPath('/market/navigation-admin'), '/admin');
  assert.equal(returnPath('/atlas/'), '/atlas/');
  assert.equal(returnPath('/market/atlas/'), '/atlas/');
  for (const next of [
    null,
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/admin?next=//evil.example',
    '/admin/../evil',
    '/%61dmin',
    '/admin\n',
    '\"><script>alert(1)</script>',
  ]) {
    assert.equal(returnPath(next), '/market/');
    const response = await request('/market/login?next=' + encodeURIComponent(next ?? ''));
    assert.match(await response.text(), /name="next" value="\/market\/"/);
  }
});
test('redirects preserve query strings and legacy paths', async () => {
  const r = await worker.fetch(
    new Request('https://xinfei.li/atlas/editor/?scope=local&id=a%20b'),
    env,
  );
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://poe2.page/atlas/editor/?scope=local&id=a%20b');
  const canonical = await request('/market/atlas/editor/?id=x');
  assert.equal(canonical.status, 308);
  assert.equal(canonical.headers.get('location'), 'https://poe2.page/atlas/editor/?id=x');
});
test('internal asset namespace is never exposed as a second public app', async () => {
  for (const url of ['/_market', '/_market/index.html', '/_market/atlas/index.html'])
    assert.equal((await request(url)).status, 404);
});
test('cross-origin writes are refused before accessing D1', async () => {
  const r = await request('/market/api/archives', {
    method: 'POST',
    headers: { origin: 'https://example.invalid' },
    body: '{}',
  });
  assert.equal(r.status, 403);
});
test('login view loads separate stylesheet with a restrictive CSP', async () => {
  const r = await request('/market/login');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /href="\/market\/login.css"/);
  assert.doesNotMatch(html, /style="/);
  assert.match(r.headers.get('content-security-policy'), /style-src 'self'/);
});
