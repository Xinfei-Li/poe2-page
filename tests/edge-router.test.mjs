import test from 'node:test';
import assert from 'node:assert/strict';
import { isSeparatedRoute, routeEdgeRequest } from '../src/server/edge-router.ts';

const destinations = [
  'https://poe2.page/',
  'https://poe2.page/market/',
  'https://poe2.page/atlas/',
  'https://poe2.page/poe2_leveling_guide.html',
];

const nextHandler = async (request) =>
  new Response(`astro:${new URL(request.url).pathname}`, {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  });

test('xinfei.li serves four tool destinations, CSS, robots.txt, and 301 deep-bookmark redirects', async () => {
  for (const path of ['/', '/index.html', '/?from=bookmark']) {
    const res = await routeEdgeRequest(
      new Request('https://xinfei.li' + path),
      {},
      null,
      nextHandler,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('location'), null);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.match(res.headers.get('content-security-policy') || '', /default-src 'none'/);
    const html = await res.text();
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(links, destinations);
    assert.doesNotMatch(html, /<script\b|http-equiv="refresh"|<form\b/i);
  }

  const css = await routeEdgeRequest(
    new Request('https://xinfei.li/portal-assets/portal.css'),
    {},
    null,
    nextHandler,
  );
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type') || '', /text\/css/);
  assert.match(await css.text(), /\.portal-link/);

  const missingCss = await routeEdgeRequest(
    new Request('https://xinfei.li/portal-assets/missing.css'),
    {},
    null,
    nextHandler,
  );
  assert.equal(missingCss.status, 404);

  const robots = await routeEdgeRequest(
    new Request('https://xinfei.li/robots.txt'),
    {},
    null,
    nextHandler,
  );
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Allow: \//);

  const deep = await routeEdgeRequest(
    new Request('https://xinfei.li/market/?tab=recent'),
    {},
    null,
    nextHandler,
  );
  assert.equal(deep.status, 301);
  assert.equal(deep.headers.get('location'), 'https://poe2.page/market/?tab=recent');

  const write = await routeEdgeRequest(
    new Request('https://xinfei.li/', { method: 'POST' }),
    {},
    null,
    nextHandler,
  );
  assert.equal(write.status, 405);
  assert.equal(write.headers.get('allow'), 'GET, HEAD');
});

test('local /xinfei alias is gated by LOCAL_PORTAL=1 and stays 404 in production', async () => {
  for (const path of ['/xinfei', '/xinfei/']) {
    const prod = await routeEdgeRequest(
      new Request('https://poe2.page' + path),
      {},
      null,
      nextHandler,
    );
    assert.equal(prod.status, 404);

    const local = await routeEdgeRequest(
      new Request('http://127.0.0.1:4321' + path),
      { LOCAL_PORTAL: '1' },
      null,
      nextHandler,
    );
    assert.equal(local.status, 200);
    assert.match(await local.text(), /https:\/\/poe2\.page\/market\//);
  }
});

test('Scheme A separated worker routes return 404 while main Astro and API routes delegate cleanly', async () => {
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

  for (const delegated of ['/', '/admin/', '/api/cms/auth', '/api/cms/callback', '/api/contact']) {
    assert.equal(isSeparatedRoute(delegated), false, delegated);
    const res = await routeEdgeRequest(
      new Request('https://poe2.page' + delegated),
      {},
      null,
      nextHandler,
    );
    assert.equal(res.status, 200, delegated);
    assert.equal(await res.text(), `astro:${delegated}`);
  }
});
