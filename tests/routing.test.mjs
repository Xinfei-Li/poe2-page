import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.ts';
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
    ['/market/navigation-admin', '/index.html'],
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
