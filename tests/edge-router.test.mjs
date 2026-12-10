import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedMainHost,
  isSeparatedRoute,
  parseExtraAllowedHosts,
  routeEdgeRequest,
} from '../src/server/edge-router.ts';
import { resolveCloudflareEnv } from '../src/server/cloudflare-env.ts';

test('unknown hosts and their subdomains return 404 without reaching the app', async () => {
  let delegated = false;
  const nextHandler = async () => {
    delegated = true;
    return new Response('should not run', { status: 200 });
  };

  for (const url of [
    'https://example.com/',
    'https://example.com/index.html',
    'https://example.com/assets/site.css',
    'https://example.com/market/',
    'https://sub.example.com/',
    'https://unknown.example/',
    'https://evil.example/api/contact',
  ]) {
    const parsed = new URL(url);
    assert.equal(isAllowedMainHost(parsed.hostname), false, url);
    const res = await routeEdgeRequest(new Request(url), {}, null, nextHandler);
    assert.equal(res.status, 404, url);
    assert.equal(await res.text(), 'Not found');
  }
  assert.equal(delegated, false);
});

test('unknown paths delegate to Astro and preserve its 404 response', async () => {
  const delegated = [];
  const nextHandler = async (request) => {
    delegated.push(new URL(request.url).pathname);
    return new Response('Not found', { status: 404 });
  };
  const paths = [
    '/xinfei',
    '/xinfei/',
    '/xinfei/nested/path',
    '/portal-assets',
    '/portal-assets/',
    '/portal-assets/portal.css',
    '/unknown/path',
  ];
  for (const path of paths) {
    assert.equal(isSeparatedRoute(path), false, path);
    const res = await routeEdgeRequest(
      new Request('https://poe2.page' + path),
      {},
      null,
      nextHandler,
    );
    assert.equal(res.status, 404, path);
    assert.equal(await res.text(), 'Not found');
  }
  assert.deepEqual(delegated, paths);
});

test('Scheme A separated worker routes return 404 while poe2.page Astro and API routes delegate with bound env', async () => {
  const nextHandler = async (request) => {
    const env = await resolveCloudflareEnv();
    return new Response(
      JSON.stringify({
        path: new URL(request.url).pathname,
        origin: env.CMS_ALLOWED_ORIGIN ?? null,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  for (const separated of [
    '/_market',
    '/_market/index.html',
    '/market',
    '/market/',
    '/market/editor',
    '/atlas',
    '/atlas/',
    '/atlas/editor/',
    '/poe2_leveling_guide.html',
    '/poe2_act1_guide.html',
    '/poe2_crafting_codex.html',
  ]) {
    assert.equal(isSeparatedRoute(separated), true, separated);
    const res = await routeEdgeRequest(
      new Request('https://poe2.page' + separated),
      {},
      null,
      nextHandler,
    );
    assert.equal(res.status, 404, separated);
  }

  for (const origin of [
    'https://poe2.page',
    'https://poe2-page.example.workers.dev',
    'http://127.0.0.1:8796',
    'http://localhost:8816',
  ]) {
    assert.equal(isAllowedMainHost(new URL(origin).hostname), true, origin);
  }

  for (const delegated of ['/', '/admin/', '/api/cms/auth', '/api/cms/callback']) {
    assert.equal(isSeparatedRoute(delegated), false, delegated);
    const res = await routeEdgeRequest(
      new Request('https://poe2.page' + delegated),
      { CMS_ALLOWED_ORIGIN: 'https://poe2.page' },
      null,
      nextHandler,
    );
    assert.equal(res.status, 200, delegated);
    assert.equal(res.headers.get('X-Robots-Tag'), null);
    assert.deepEqual(await res.json(), { path: delegated, origin: 'https://poe2.page' });
  }
});

test('EXTRA_ALLOWED_HOSTS permits only configured test hosts with noindex and still rejects separated routes', async () => {
  const delegated = [];
  const nextHandler = async (request) => {
    delegated.push(new URL(request.url).hostname);
    return new Response(
      JSON.stringify({ host: new URL(request.url).hostname, path: new URL(request.url).pathname }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  };

  const env = {
    EXTRA_ALLOWED_HOSTS: ' test.poe2.page, https://bad.example/path ',
  };
  const parsed = parseExtraAllowedHosts(env.EXTRA_ALLOWED_HOSTS);
  assert.deepEqual([...parsed], ['test.poe2.page']);
  assert.equal(isAllowedMainHost('test.poe2.page'), false);
  assert.equal(isAllowedMainHost('test.poe2.page', env.EXTRA_ALLOWED_HOSTS), true);
  for (const host of [
    'example.com',
    'sub.example.com',
    'other.poe2.page',
    'sub.test.poe2.page',
    'bad.example',
  ]) {
    assert.equal(isAllowedMainHost(host, env.EXTRA_ALLOWED_HOSTS), false, host);
    assert.equal(isAllowedMainHost(host, parsed), false, host);
  }

  const okRes = await routeEdgeRequest(
    new Request('https://test.poe2.page/'),
    env,
    null,
    nextHandler,
  );
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.deepEqual(await okRes.json(), { host: 'test.poe2.page', path: '/' });

  const separatedRes = await routeEdgeRequest(
    new Request('https://test.poe2.page/market'),
    env,
    null,
    nextHandler,
  );
  assert.equal(separatedRes.status, 404);

  for (const host of [
    'example.com',
    'sub.example.com',
    'other.poe2.page',
    'sub.test.poe2.page',
    'bad.example',
  ]) {
    const res = await routeEdgeRequest(new Request(`https://${host}/`), env, null, nextHandler);
    assert.equal(res.status, 404, host);
    assert.equal(await res.text(), 'Not found');
  }
  assert.deepEqual(delegated, ['test.poe2.page']);
});
