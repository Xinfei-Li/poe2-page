import test from 'node:test';
import assert from 'node:assert/strict';
import homeWorker from '../apps/home/worker.ts';
import { homeApi } from '../apps/home/server/api-router.ts';
import worker from '../worker.ts';

const origin = 'https://poe2.page';
const request = (path, options) => new Request(origin + path, options);

test('the home application guards its own admin document and canonicalizes legacy URLs', async () => {
  const assets = [];
  const env = {
    ASSETS: {
      async fetch(req) {
        assets.push(new URL(req.url).pathname);
        return new Response('asset');
      },
    },
  };
  for (const path of ['/admin', '/admin/', '/market/navigation-admin']) {
    const response = await homeWorker.fetch(request(path), env);
    assert.equal(response.status, 303);
    assert.equal(
      response.headers.get('location'),
      path === '/admin' ? '/market/login?next=/admin' : '/admin',
    );
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  }
  assert.deepEqual(assets, []);
  assert.equal((await homeWorker.fetch(request('/'), env)).status, 200);
  await homeWorker.fetch(request('/assets/progress.js'), env);
  assert.deepEqual(assets, ['/index.html', '/assets/progress.js']);
});

test('the home API boundary passes unrelated requests through without touching D1', async () => {
  const env = {
    DB: {
      prepare() {
        assert.fail('An unmatched route must not access the database');
      },
    },
  };
  for (const path of ['/market/api/archives', '/market/login', '/atlas/', '/unknown']) {
    assert.equal(await homeApi(request(path), env), null);
  }
});

test('all home API families retain source checks and private read authorization', async () => {
  const env = {
    DB: {
      prepare() {
        assert.fail('Invalid sources and anonymous private reads must not access D1');
      },
    },
  };
  for (const path of [
    '/market/api/navigation/submissions',
    '/market/api/navigation/sites',
    '/market/api/navigation/analytics',
    '/market/api/guestbook/admin',
  ]) {
    const response = await homeApi(request(path), env);
    assert.equal(response.status, 403);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  for (const path of [
    '/market/api/navigation/submissions',
    '/market/api/navigation/catalog',
    '/market/api/navigation/sites',
    '/market/api/navigation/events',
    '/market/api/navigation/analytics',
    '/market/api/guestbook',
    '/market/api/guestbook/admin',
  ]) {
    for (const headers of [{}, { origin: 'https://elsewhere.example' }]) {
      const response = await homeApi(request(path, { method: 'POST', headers }), env);
      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), { error: '无效来源。' });
    }
  }
  for (const [path, method] of [
    ['/market/api/navigation/catalog', 'HEAD'],
    ['/market/api/navigation/events', 'GET'],
    ['/market/api/guestbook', 'HEAD'],
  ]) {
    const response = await homeApi(request(path, { method }), env);
    assert.equal(response.status, 405);
  }
});

test('home API outages retain the host error response and preview headers', async () => {
  const response = await worker.fetch(request('/market/api/navigation/catalog'), {
    APP_ENV: 'preview',
    ASSETS: {
      async fetch() {
        assert.fail('An API failure must never fall back to an application document');
      },
    },
    DB: {
      prepare() {
        throw new Error('Synthetic database outage');
      },
    },
  });
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(response.headers.get('x-poe2-environment'), 'preview');
  assert.deepEqual(await response.json(), {
    error: '服务暂时不可用，请导出本地备份并稍后重试。',
  });
});
