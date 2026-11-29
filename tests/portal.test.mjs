import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.ts';

const env = {
  ASSETS: {
    fetch: async (request) => new Response(new URL(request.url).pathname),
  },
};
const destinations = [
  'https://poe2.page/',
  'https://poe2.page/market/',
  'https://poe2.page/atlas/',
  'https://poe2.page/poe2_leveling_guide.html',
];

test('xinfei.li serves four tool destinations without redirecting or starting the home application', async () => {
  for (const path of ['/', '/index.html', '/?source=bookmark']) {
    const response = await worker.fetch(new Request('https://xinfei.li' + path), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('location'), null);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'/);
    const html = await response.text();
    const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(links, destinations);
    assert.doesNotMatch(html, /<script\b|http-equiv="refresh"|<form\b/i);
    assert.match(html, /href="\/portal-assets\/portal\.css"/);
  }
});

test('portal handles HEAD and rejects writes before touching application state', async () => {
  const head = await worker.fetch(new Request('https://xinfei.li/', { method: 'HEAD' }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const response = await worker.fetch(new Request('https://xinfei.li/', { method }), env);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
  }
});

test('portal preview is isolated from production and uses the same four-link page', async () => {
  for (const path of ['/xinfei', '/xinfei/']) {
    const url = 'https://preview.poe2.page' + path;
    const response = await worker.fetch(new Request(url), { ...env, APP_ENV: 'preview' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('location'), null);
    assert.equal(response.headers.get('x-poe2-environment'), 'preview');
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
    const actual = await worker.fetch(new Request('https://xinfei.li/'), env);
    assert.equal(await response.text(), await actual.text());
    assert.equal((await worker.fetch(new Request('https://poe2.page' + path), env)).status, 404);
  }
});

test('portal stylesheet is served on its own host and in preview without a cross-domain redirect', async () => {
  for (const origin of ['https://xinfei.li', 'https://preview.poe2.page']) {
    const response = await worker.fetch(new Request(origin + '/portal-assets/portal.css'), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('location'), null);
    assert.equal(await response.text(), '/portal-assets/portal.css');
    assert.equal(
      (await worker.fetch(new Request(origin + '/portal-assets/missing.css'), env)).status,
      404,
    );
  }
});
