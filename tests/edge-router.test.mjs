import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedMainHost,
  isSeparatedRoute,
  routeEdgeRequest,
} from '../src/server/edge-router.ts';
import { resolveCloudflareEnv } from '../src/server/cloudflare-env.ts';

test('unknown hosts and their subdomains return 404 without reaching the app', async () => {
  let delegated = false;
  const nextHandler = async () => {
    delegated = true;
    return new Response('should not run', { status: 200 });
  };

  for (const host of [
    'example.com',
    'sub.example.com',
    'unknown.example',
    'evil.example',
    'test.poe2.page',
    'sub.test.poe2.page',
    'nested.sub.test.poe2.page',
    'other.poe2.page',
    'poe2-page.trade',
    'test.poe2-page.trade',
    'nested.sub.poe2-page.trade',
    'poe2-page.example.workers.dev',
    'workers.dev',
    'poe2.page.evil.example',
    'localhost.evil.example',
  ]) {
    assert.equal(isAllowedMainHost(host), false, host);
    for (const pathname of [
      '/',
      '/index.html',
      '/assets/site.css',
      '/og-image.png',
      '/market/',
      '/api/contact',
      '/api/cms/auth',
    ]) {
      const url = `https://${host}${pathname}`;
      const res = await routeEdgeRequest(new Request(url), {}, null, nextHandler);
      assert.equal(res.status, 404, url);
      assert.equal(await res.text(), 'Not found', url);
    }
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

test('archived-site routes return 404 while poe2.page Astro and API routes delegate with bound env', async () => {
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
    'http://127.0.0.1:8796',
    'http://localhost:8816',
    'http://[::1]:8816',
  ]) {
    assert.equal(isAllowedMainHost(new URL(origin).hostname), true, origin);
    for (const delegated of ['/', '/admin/', '/api/cms/auth', '/api/cms/callback']) {
      assert.equal(isSeparatedRoute(delegated), false, delegated);
      const res = await routeEdgeRequest(
        new Request(origin + delegated),
        { CMS_ALLOWED_ORIGIN: 'https://poe2.page' },
        null,
        nextHandler,
      );
      assert.equal(res.status, 200, origin + delegated);
      assert.equal(res.headers.get('X-Robots-Tag'), null);
      assert.deepEqual(await res.json(), { path: delegated, origin: 'https://poe2.page' });
    }
  }
});
