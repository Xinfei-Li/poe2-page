import assert from 'node:assert/strict';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8790');
// Live smoke checks are strictly read-only GET requests: no writes, no logins, no emails sent.
const get = (path, options = {}) =>
  fetch(new URL(path, base), {
    ...options,
    method: 'GET',
    credentials: 'omit',
    signal: AbortSignal.timeout(20000),
  });

const pages = ['/', '/admin/'];
const assets = new Set();

for (const pathname of pages) {
  const response = await get(pathname);
  assert.equal(response.status, 200, pathname);
  assert.match(response.headers.get('content-type') || '', /text\/html/, pathname);
  const html = await response.text();
  assert.doesNotMatch(html, /client_secret/i, `${pathname} must never embed OAuth client_secret`);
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

// Decap CMS static config must be reachable and never contain secrets.
const cmsConfig = await get('/admin/config.yml');
assert.equal(cmsConfig.status, 200, '/admin/config.yml');
const cmsConfigText = await cmsConfig.text();
assert.doesNotMatch(cmsConfigText, /client_secret/i, 'Decap config must never embed client_secret');

// Private contact endpoint accepts POST only; GET must never expose submissions.
const contactGet = await get('/api/contact');
assert.equal(contactGet.status, 405, '/api/contact must reject GET');

// Retired public guestbook and extracted portal routes must stay 404 on poe2.page.
for (const retired of [
  '/api/guestbook',
  '/api/guestbook/admin',
  '/xinfei/',
  '/portal-assets/portal.css',
]) {
  const res = await get(retired);
  assert.equal(res.status, 404, `retired route must return 404: ${retired}`);
}

// Decap OAuth auth endpoint either redirects cleanly to GitHub (302) or blocks fail-closed (503).
const cmsAuth = await get('/api/cms/auth', { redirect: 'manual' });
assert.ok(
  cmsAuth.status === 302 || cmsAuth.status === 503,
  `/api/cms/auth must return 302 or fail-closed 503, got ${cmsAuth.status}`,
);
if (cmsAuth.status === 302) {
  const target = new URL(cmsAuth.headers.get('location') || '');
  assert.equal(target.origin, 'https://github.com', 'OAuth redirect must target github.com');
  assert.equal(target.pathname, '/login/oauth/authorize');
  assert.equal(target.searchParams.get('code_challenge_method'), 'S256');
} else {
  const payload = await cmsAuth.json();
  assert.equal(payload.ok, false);
  assert.equal(payload.code, 'CMS_OAUTH_NOT_CONFIGURED');
}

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
    cmsAuthStatus: cmsAuth.status,
    base: base.origin,
    status: 'passed',
  }),
);
