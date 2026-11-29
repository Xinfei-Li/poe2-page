import assert from 'node:assert/strict';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8790');
// Live smoke checks are read-only: browser interactions and writes belong in local E2E.
const get = (path, options = {}) =>
  fetch(new URL(path, base), {
    ...options,
    method: 'GET',
    credentials: 'omit',
    signal: AbortSignal.timeout(20000),
  });
const pages = ['/', '/login'];
const assets = new Set([new URL('/home/world.webp', base).href]);
for (const pathname of pages) {
  const response = await get(pathname);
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
  const response = await get(asset);
  assert.equal(response.status, 200, asset);
  const type = response.headers.get('content-type') || '';
  if (/\.(?:js|css)(?:\?|$)/.test(asset)) assert.doesNotMatch(type, /text\/html/, asset);
  if (/\.js(?:\?|$)/.test(asset)) {
    const script = await response.text();
    for (const match of script.matchAll(
      /\b(?:from|import)\s*(?:\(\s*)?(["'`])([^"'`]+\.js(?:\?[^"'`]*)?)\1/g,
    )) {
      if (match[2].includes('${')) continue;
      const dependency = new URL(match[2], asset);
      if (dependency.origin === base.origin) assets.add(dependency.href);
    }
    assert.ok(assets.size < 500, 'unexpectedly large module graph');
  }
}
const catalog = await get('/api/navigation/catalog');
assert.equal(catalog.status, 200, 'public navigation catalog');
const { sites } = await catalog.json();
assert.ok(Array.isArray(sites), 'catalog sites must be an array');
assert.equal(new Set(sites.map((site) => site.id)).size, sites.length, 'unique catalog IDs');
for (const site of sites) {
  assert.ok(
    !['tool-trade', 'tool-atlas', 'tool-leveling'].includes(site.id),
    'separated tools must not appear in the public navigation catalog',
  );
  assert.equal(typeof site.id, 'string');
  assert.equal(typeof site.title, 'string');
  assert.equal(typeof site.url, 'string');
  assert.equal(site.hidden, false, 'hidden sites must not appear in the public catalog');
}
const guestbook = await get('/api/guestbook');
assert.equal(guestbook.status, 200, 'public guestbook');
const guestbookData = await guestbook.json();
assert.ok(Array.isArray(guestbookData.messages), 'guestbook messages must be an array');
assert.equal(typeof guestbookData.hasMore, 'boolean', 'guestbook pagination must be explicit');
for (const message of guestbookData.messages) {
  assert.equal(message.status, 'published', 'only approved messages may be public');
  for (const field of ['fingerprint', 'ip_hash', 'ip']) {
    assert.equal(field in message, false, 'internal guestbook fields must remain private');
  }
}
for (const name of ['submissions', 'sites', 'analytics']) {
  const response = await get(`/api/navigation/${name}`);
  assert.equal(response.status, 403, `anonymous visitors cannot read navigation ${name}`);
}
assert.equal(
  (await get('/api/guestbook/admin')).status,
  403,
  'anonymous visitors cannot read guestbook moderation',
);
for (const path of ['/admin/']) {
  const legacyPage = await get(path, { redirect: 'manual' });
  assert.equal(legacyPage.status, 303, 'legacy admin routes redirect to the canonical entry');
  assert.equal(legacyPage.headers.get('location'), '/admin', path);
  assert.equal(legacyPage.headers.get('cache-control'), 'no-store', path);
  assert.equal(await legacyPage.text(), '', path);
}
const adminPage = await get('/admin', { redirect: 'manual' });
assert.equal(adminPage.status, 303, 'anonymous visitors cannot load the admin page');
assert.equal(adminPage.headers.get('location'), '/login?next=/admin');
assert.equal(adminPage.headers.get('cache-control'), 'no-store');
assert.equal(await adminPage.text(), '');
const isLocalOrigin = ['127.0.0.1', 'localhost', '::1'].includes(base.hostname);
if (isLocalOrigin) {
  for (const removed of ['/market/', '/atlas/', '/poe2_leveling_guide.html']) {
    assert.equal(
      (await get(removed)).status,
      404,
      `separated route must be 404 locally: ${removed}`,
    );
  }
} else {
  for (const mounted of ['/market/', '/atlas/', '/poe2_leveling_guide.html']) {
    assert.equal(
      (await get(mounted)).status,
      200,
      `Scheme A mounted worker route must be 200: ${mounted}`,
    );
  }
  for (const invalid of ['/marketplace', '/atlas-extra', '/assets/base.css.map']) {
    assert.equal((await get(invalid)).status, 404, `non-allowlisted route must be 404: ${invalid}`);
  }
}
console.log(
  JSON.stringify({
    pages: pages.length,
    assets: assets.size,
    publicApis: 2,
    base: base.origin,
    status: 'passed',
  }),
);
