import assert from 'node:assert/strict';

const url = new URL(process.argv[2] || 'https://xinfei.li/');
const get = (target) =>
  fetch(target, {
    method: 'GET',
    redirect: 'manual',
    credentials: 'omit',
    signal: AbortSignal.timeout(20000),
  });
const response = await get(url);
assert.equal(response.status, 200, 'portal must load without redirecting');
assert.equal(response.headers.get('location'), null);
assert.match(response.headers.get('content-type') || '', /text\/html/);
const html = await response.text();
assert.deepEqual(
  [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]),
  [
    'https://poe2.page/',
    'https://poe2.page/market/',
    'https://poe2.page/atlas/',
    'https://poe2.page/poe2_leveling_guide.html',
  ],
);
assert.doesNotMatch(html, /<script\b|http-equiv="refresh"/i);
assert.match(html, /href="\/portal-assets\/portal\.css"/);
const stylesheet = await get(new URL('/portal-assets/portal.css', url));
assert.equal(stylesheet.status, 200);
assert.match(stylesheet.headers.get('content-type') || '', /text\/css/);
console.log(JSON.stringify({ base: url.href, links: 4, styles: 1, status: 'passed' }));
