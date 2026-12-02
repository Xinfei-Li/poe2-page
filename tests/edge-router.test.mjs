import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedMainHost,
  isRetiredPortalPath,
  isSeparatedRoute,
  parseExtraAllowedHosts,
  routeEdgeRequest,
} from '../src/server/edge-router.ts';
import { resolveCloudflareEnv } from '../src/server/cloudflare-env.ts';

test('xinfei.li and unknown hosts return 404 and never render an independent portal on poe2-page', async () => {
  let delegated = false;
  const nextHandler = async () => {
    delegated = true;
    return new Response('should not run', { status: 200 });
  };

  for (const url of [
    'https://xinfei.li/',
    'https://xinfei.li/index.html',
    'https://xinfei.li/portal-assets/portal.css',
    'https://xinfei.li/market/',
    'https://sub.xinfei.li/',
    'https://unknown.example/',
    'https://evil.example/api/contact',
  ]) {
    const parsed = new URL(url);
    assert.equal(isAllowedMainHost(parsed.hostname), false, url);
    const res = await routeEdgeRequest(new Request(url), {}, null, nextHandler);
    assert.equal(res.status, 404, url);
    assert.doesNotMatch(await res.text(), /<title>xinfei\.li<\/title>/i);
  }
  assert.equal(delegated, false);
});

test('retired portal paths on poe2.page return 404 after extraction to xinfei-portal', async () => {
  const nextHandler = async () => new Response('unexpected', { status: 200 });
  for (const path of ['/xinfei', '/xinfei/', '/portal-assets', '/portal-assets/portal.css']) {
    assert.equal(isRetiredPortalPath(path), true, path);
    const res = await routeEdgeRequest(
      new Request('https://poe2.page' + path),
      { LOCAL_PORTAL: '1' },
      null,
      nextHandler,
    );
    assert.equal(res.status, 404, path);
  }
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

  for (const delegated of ['/', '/admin/', '/api/cms/auth', '/api/cms/callback', '/api/contact']) {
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

test('EXTRA_ALLOWED_HOSTS permits configured SaaS test hosts with noindex while still rejecting xinfei.li and separated routes', async () => {
  const nextHandler = async (request) =>
    new Response(
      JSON.stringify({ host: new URL(request.url).hostname, path: new URL(request.url).pathname }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );

  const env = {
    EXTRA_ALLOWED_HOSTS: ' test.poe2.page, xinfei.li, sub.xinfei.li, https://bad.example/path ',
  };
  const parsed = parseExtraAllowedHosts(env.EXTRA_ALLOWED_HOSTS);
  assert.deepEqual([...parsed], ['test.poe2.page']);
  assert.equal(isAllowedMainHost('test.poe2.page'), false);
  assert.equal(isAllowedMainHost('test.poe2.page', env.EXTRA_ALLOWED_HOSTS), true);
  assert.equal(isAllowedMainHost('xinfei.li', env.EXTRA_ALLOWED_HOSTS), false);
  assert.equal(isAllowedMainHost('sub.xinfei.li', env.EXTRA_ALLOWED_HOSTS), false);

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

  const xinfeiRes = await routeEdgeRequest(
    new Request('https://xinfei.li/'),
    env,
    null,
    nextHandler,
  );
  assert.equal(xinfeiRes.status, 404);

  const otherRes = await routeEdgeRequest(
    new Request('https://other.poe2.page/'),
    env,
    null,
    nextHandler,
  );
  assert.equal(otherRes.status, 404);
});
