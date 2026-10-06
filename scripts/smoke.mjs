import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const base = new URL(process.argv[2] || 'http://127.0.0.1:8790');
const chapters = JSON.parse(
  await readFile(new URL('../apps/home/guides/data/chapters.json', import.meta.url), 'utf8'),
);
const pages = [
  '/',
  '/market/',
  '/market/editor',
  '/atlas/',
  '/atlas/editor/',
  '/market/login',
  ...chapters.map((chapter) => '/' + chapter.file),
];
const assets = new Set([new URL('/home/world.webp', base).href]);
for (const pathname of pages) {
  const response = await fetch(new URL(pathname, base), { signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, pathname);
  assert.match(response.headers.get('content-type') || '', /text\/html/, pathname);
  const html = await response.text();
  const documentBase = new URL(html.match(/<base[^>]*href="([^"]+)"/)?.[1] || pathname, base);
  for (const match of html.matchAll(/<(?:script|link|img)\b[^>]*(?:src|href)="([^"]+)"[^>]*>/g)) {
    if (match[0].startsWith('<link') && !/rel="(?:stylesheet|preload|icon)"/.test(match[0]))
      continue;
    const url = new URL(match[1], documentBase);
    if (url.origin === base.origin) assets.add(url.href);
  }
}
for (const asset of assets) {
  const response = await fetch(asset, { signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, asset);
  const type = response.headers.get('content-type') || '';
  if (/\.(?:js|css)(?:\?|$)/.test(asset)) assert.doesNotMatch(type, /text\/html/, asset);
}
for (const pathname of ['/market/api/archives', '/market/api/atlas-archives']) {
  const response = await fetch(new URL(pathname, base), { signal: AbortSignal.timeout(20000) });
  assert.equal(response.status, 200, pathname);
  const result = await response.json();
  assert.ok(Array.isArray(result.archives));
  assert.equal(result.isAdmin, false);
}
const catalog = await fetch(new URL('/market/api/navigation/catalog', base));
assert.equal(catalog.status, 200, 'public navigation catalog');
const { sites } = await catalog.json();
assert.ok(Array.isArray(sites), 'catalog sites must be an array');
assert.equal(new Set(sites.map((site) => site.id)).size, sites.length, 'unique catalog IDs');
for (const site of sites) {
  assert.equal(typeof site.id, 'string');
  assert.equal(typeof site.title, 'string');
  assert.equal(typeof site.url, 'string');
  assert.equal(site.hidden, false, 'hidden sites must not appear in the public catalog');
}
for (const name of ['submissions', 'sites', 'analytics']) {
  const response = await fetch(new URL(`/market/api/navigation/${name}`, base));
  assert.equal(response.status, 403, `anonymous visitors cannot read navigation ${name}`);
}
const adminPage = await fetch(new URL('/market/navigation-admin', base), { redirect: 'manual' });
assert.equal(adminPage.status, 303, 'anonymous visitors cannot load the admin page');
assert.equal(adminPage.headers.get('location'), '/market/login?next=/market/navigation-admin');
assert.equal(adminPage.headers.get('cache-control'), 'no-store');
assert.equal(await adminPage.text(), '');
assert.equal((await fetch(new URL('/_market/index.html', base))).status, 404);
console.log(
  JSON.stringify({
    pages: pages.length,
    assets: assets.size,
    publicApis: 3,
    base: base.origin,
    status: 'passed',
  }),
);
