import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleCmsAuth, handleCmsCallback } from '../src/server/cms-oauth.ts';
import { sha256Base64Url } from '../src/server/http.ts';
import * as authRoute from '../src/pages/api/cms/auth.ts';
import * as callbackRoute from '../src/pages/api/cms/callback.ts';

const baseEnv = {
  GITHUB_OAUTH_CLIENT_ID: 'gh-client-id-123',
  GITHUB_OAUTH_CLIENT_SECRET: 'gh-client-secret-top-secret',
  CMS_ALLOWED_ORIGIN: 'https://poe2.page',
  CMS_GITHUB_REPO: 'Xinfei-Li/poe2-page',
  CMS_GITHUB_SCOPE: 'public_repo',
};

test('API route modules disable prerendering and reject non-GET methods', async () => {
  assert.equal(authRoute.prerender, false);
  assert.equal(callbackRoute.prerender, false);
  assert.equal((await authRoute.ALL()).status, 405);
  assert.equal((await callbackRoute.ALL()).status, 405);
});

test('missing OAuth credentials fail closed with 503 and never leak secrets or fake success', async () => {
  for (const endpoint of [handleCmsAuth, handleCmsCallback]) {
    const res = await endpoint(new Request('https://poe2.page/api/cms/auth'), {});
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'CMS_OAUTH_NOT_CONFIGURED');
    assert.deepEqual(body.missing, ['GITHUB_OAUTH_CLIENT_ID', 'GITHUB_OAUTH_CLIENT_SECRET']);
  }
});

test('auth rejects foreign origin, foreign referer, unknown provider, and open-redirect parameters', async () => {
  assert.equal(
    (await handleCmsAuth(new Request('https://evil.example/api/cms/auth'), baseEnv)).status,
    403,
  );
  assert.equal(
    (
      await handleCmsAuth(
        new Request('https://poe2.page/api/cms/auth', {
          headers: { Referer: 'https://evil.example/admin/' },
        }),
        baseEnv,
      )
    ).status,
    403,
  );
  assert.equal(
    (await handleCmsAuth(new Request('https://poe2.page/api/cms/auth?provider=gitlab'), baseEnv))
      .status,
    400,
  );
  for (const param of ['redirect_uri', 'redirect', 'next', 'return_to', 'origin']) {
    const res = await handleCmsAuth(
      new Request(`https://poe2.page/api/cms/auth?${param}=https://evil.example/steal`),
      baseEnv,
    );
    assert.equal(res.status, 400, param);
  }
});

test('full GitHub OAuth + PKCE + repository editor authorization + strict postMessage handshake', async () => {
  const nowMs = 1_700_000_000_000;
  const authRes = await handleCmsAuth(
    new Request('https://poe2.page/api/cms/auth?provider=github&site_id=poe2.page&scope=repo', {
      headers: { Referer: 'https://poe2.page/admin/' },
    }),
    baseEnv,
    { now: () => nowMs },
  );
  assert.equal(authRes.status, 302);
  assert.equal(authRes.headers.get('cache-control'), 'no-store');
  assert.equal(authRes.headers.get('referrer-policy'), 'no-referrer');

  const setCookie = authRes.headers.get('set-cookie') || '';
  assert.match(setCookie, /^__Secure-cms_oauth_state=/);
  assert.match(setCookie, /Path=\/api\/cms\/callback/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  const cookieHeader = setCookie.split(';')[0];

  const location = new URL(authRes.headers.get('location') || '');
  assert.equal(location.origin, 'https://github.com');
  assert.equal(location.pathname, '/login/oauth/authorize');
  assert.equal(location.searchParams.get('client_id'), baseEnv.GITHUB_OAUTH_CLIENT_ID);
  assert.equal(location.searchParams.get('redirect_uri'), 'https://poe2.page/api/cms/callback');
  // Client cannot escalate scope beyond server-configured public_repo
  assert.equal(location.searchParams.get('scope'), 'public_repo');
  assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
  const state = location.searchParams.get('state') || '';
  const codeChallenge = location.searchParams.get('code_challenge') || '';
  assert.ok(state.length >= 32);
  assert.ok(codeChallenge.length >= 43);

  let exchangedBody = null;
  let checkedRepoUrl = null;
  const mockFetch = async (url, init) => {
    if (url === 'https://github.com/login/oauth/access_token') {
      exchangedBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ access_token: 'gho_valid_editor_token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url === 'https://api.github.com/repos/Xinfei-Li/poe2-page') {
      checkedRepoUrl = url;
      assert.equal(init.headers.Authorization, 'Bearer gho_valid_editor_token');
      return new Response(
        JSON.stringify({
          full_name: 'Xinfei-Li/poe2-page',
          permissions: { pull: true, push: true, admin: false },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  const cbRes = await handleCmsCallback(
    new Request(
      `https://poe2.page/api/cms/callback?code=gh_code_123&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: cookieHeader } },
    ),
    baseEnv,
    { fetchImpl: mockFetch, now: () => nowMs + 10_000 },
  );

  assert.equal(cbRes.status, 200);
  assert.equal(checkedRepoUrl, 'https://api.github.com/repos/Xinfei-Li/poe2-page');
  // Verify PKCE code_verifier matches code_challenge from /api/cms/auth
  assert.equal(await sha256Base64Url(exchangedBody.code_verifier), codeChallenge);
  assert.equal(exchangedBody.redirect_uri, 'https://poe2.page/api/cms/callback');
  // Cookie cleared immediately (single-use)
  assert.match(cbRes.headers.get('set-cookie') || '', /Max-Age=0/);
  assert.equal(cbRes.headers.get('cache-control'), 'no-store');
  assert.equal(cbRes.headers.get('referrer-policy'), 'no-referrer');
  assert.match(cbRes.headers.get('content-security-policy') || '', /script-src 'nonce-/);

  const html = await cbRes.text();
  assert.match(html, /var targetOrigin = "https:\/\/poe2\.page"/);
  assert.match(html, /event\.origin !== targetOrigin/);
  assert.match(html, /event\.source !== window\.opener/);
  assert.match(html, /window\.opener\.postMessage\('authorizing:github', targetOrigin\)/);
  assert.match(html, /window\.opener\.postMessage\(finalMessage, targetOrigin\)/);
  // No wildcard postMessage anywhere
  assert.doesNotMatch(html, /postMessage\([^)]*['"]\*['"]/);
  // Client secret never exposed
  assert.doesNotMatch(html, /gh-client-secret-top-secret/);
});

test('callback rejects non-collaborator GitHub users without leaking token to browser', async () => {
  const nowMs = 1_700_000_000_000;
  const authRes = await handleCmsAuth(new Request('https://poe2.page/api/cms/auth'), baseEnv, {
    now: () => nowMs,
  });
  const cookieHeader = (authRes.headers.get('set-cookie') || '').split(';')[0];
  const state = new URL(authRes.headers.get('location') || '').searchParams.get('state') || '';

  const mockFetch = async (url) => {
    if (url === 'https://github.com/login/oauth/access_token') {
      return new Response(JSON.stringify({ access_token: 'gho_random_non_editor_secret' }), {
        status: 200,
      });
    }
    return new Response(
      JSON.stringify({
        full_name: 'Xinfei-Li/poe2-page',
        permissions: { pull: true, push: false, maintain: false, admin: false },
      }),
      { status: 200 },
    );
  };

  const cbRes = await handleCmsCallback(
    new Request(
      `https://poe2.page/api/cms/callback?code=gh_code_456&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: cookieHeader } },
    ),
    baseEnv,
    { fetchImpl: mockFetch, now: () => nowMs + 1000 },
  );

  assert.equal(cbRes.status, 403);
  const html = await cbRes.text();
  assert.match(html, /authorization:github:error:/);
  assert.doesNotMatch(html, /gho_random_non_editor_secret/);
});

test('callback rejects mismatched, tampered, or expired state before calling GitHub', async () => {
  const nowMs = 1_700_000_000_000;
  const authRes = await handleCmsAuth(new Request('https://poe2.page/api/cms/auth'), baseEnv, {
    now: () => nowMs,
  });
  const cookieHeader = (authRes.headers.get('set-cookie') || '').split(';')[0];
  const state = new URL(authRes.headers.get('location') || '').searchParams.get('state') || '';

  let fetchCalled = false;
  const failIfCalled = async () => {
    fetchCalled = true;
    throw new Error('GitHub must not be contacted on invalid state');
  };

  // Wrong state
  const badState = await handleCmsCallback(
    new Request('https://poe2.page/api/cms/callback?code=abc&state=wrong-state-value-123456', {
      headers: { Cookie: cookieHeader },
    }),
    baseEnv,
    { fetchImpl: failIfCalled, now: () => nowMs + 1000 },
  );
  assert.equal(badState.status, 400);

  // Tampered cookie signature
  const tampered = await handleCmsCallback(
    new Request(`https://poe2.page/api/cms/callback?code=abc&state=${encodeURIComponent(state)}`, {
      headers: { Cookie: cookieHeader.slice(0, -3) + 'AAA' },
    }),
    baseEnv,
    { fetchImpl: failIfCalled, now: () => nowMs + 1000 },
  );
  assert.equal(tampered.status, 400);

  // Expired (> 5 min)
  const expired = await handleCmsCallback(
    new Request(`https://poe2.page/api/cms/callback?code=abc&state=${encodeURIComponent(state)}`, {
      headers: { Cookie: cookieHeader },
    }),
    baseEnv,
    { fetchImpl: failIfCalled, now: () => nowMs + 6 * 60 * 1000 },
  );
  assert.equal(expired.status, 400);
  assert.equal(fetchCalled, false);
});

test('public/admin/index.html pins absolute /admin/config.yml so /admin without trailing slash never 404s', () => {
  const html = readFileSync(new URL('../public/admin/index.html', import.meta.url), 'utf8');
  assert.match(
    html,
    /<link\s+href="\/admin\/config\.yml"\s+type="text\/yaml"\s+rel="cms-config-url"\s*\/>/,
  );
});

test('server outbound fetch uses workerd-compatible redirect: manual (never redirect: error) and rejects 3xx', async () => {
  for (const rel of ['../src/server/cms-oauth.ts', '../src/server/contact-api.ts']) {
    const src = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.doesNotMatch(
      src,
      /redirect:\s*['"]error['"]/,
      `${rel} must use redirect: 'manual' because Cloudflare workerd throws on redirect: 'error'`,
    );
  }

  const nowMs = 1_700_000_000_000;
  const authRes = await handleCmsAuth(new Request('https://poe2.page/api/cms/auth'), baseEnv, {
    now: () => nowMs,
  });
  const cookieHeader = (authRes.headers.get('set-cookie') || '').split(';')[0];
  const state = new URL(authRes.headers.get('location') || '').searchParams.get('state') || '';

  let seenRedirect = '';
  const res = await handleCmsCallback(
    new Request(`https://poe2.page/api/cms/callback?code=abc&state=${encodeURIComponent(state)}`, {
      headers: { Cookie: cookieHeader },
    }),
    baseEnv,
    {
      now: () => nowMs + 1000,
      fetchImpl: async (_url, init) => {
        seenRedirect = String(init?.redirect ?? '');
        return new Response(null, { status: 302, headers: { Location: 'https://evil.example' } });
      },
    },
  );
  assert.equal(seenRedirect, 'manual');
  assert.equal(res.status, 502);
});
