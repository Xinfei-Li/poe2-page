import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import rawNav from '../src/data/navigation.json' with { type: 'json' };
import { handleCmsAuth, handleCmsCallback } from '../src/server/cms-oauth.ts';

const visibleSites = [...rawNav.sites]
  .filter((site) => !site.hidden)
  .sort((a, b) => a.position - b.position);
const expectedSiteCount = visibleSites.length;
const dailySites = visibleSites.filter(
  (site) => site.homeGroup === 'daily' && site.section === 'websites',
);
const essentialSites = visibleSites.filter(
  (site) => site.homeGroup === 'essential' && site.section === 'websites',
);
const proxySites = visibleSites.filter((site) => site.needsProxy);
const expectedFirstSiteId = (dailySites[0] ?? essentialSites[0] ?? visibleSites[0])?.id ?? '';

const shotDir = path.resolve('.local', 'e2e-shots');
mkdirSync(shotDir, { recursive: true });

test.describe('PoE2.page Astro + Decap CMS interactive acceptance', () => {
  test('renders migrated production catalog, filters by scope/topic/search, and stays responsive', async ({
    page,
  }, testInfo) => {
    await page.goto('/');

    // 1. Migrated live overrides preserved (not default seed)
    const cards = page.locator('#directory-panel .website-card');
    await expect(cards).toHaveCount(expectedSiteCount);
    await expect(cards.first()).toHaveAttribute('data-site-id', expectedFirstSiteId);
    await expect(page.locator('[data-site-id="usagi-deals"]')).toContainText(
      '作者 · 海绵宝宝爪巴儿',
    );
    await expect(page.locator('[data-site-id="craft-of-exile"] a.website-link')).toHaveAttribute(
      'href',
      'https://www.craftofexile.com/?game=poe2',
    );
    // No retired public guestbook
    await expect(page.locator('#guestbook')).toHaveCount(0);

    // Caption no longer mentions local-only favorites; add/backup header actions are gone
    await expect(page.locator('.directory-caption')).toHaveText(
      '精选 PoE2 常用工具、资料库与攻略社区',
    );
    await expect(page.locator('#btn-open-add-site')).toHaveCount(0);
    await expect(page.locator('#btn-open-backup')).toHaveCount(0);
    await expect(page.locator('#dialog-add-site')).toHaveCount(0);
    await expect(page.locator('#dialog-backup')).toHaveCount(0);

    // Default view: 02 站长每日推荐(2/10) + 03 核心必备 + 04 常用网站 without duplicates
    await expect(page.locator('#daily-picks .section-number')).toHaveText('02');
    await expect(page.locator('#daily-picks h2')).toHaveText('站长每日推荐(2/10)');
    await expect(page.locator('#daily-picks .website-card')).toHaveCount(dailySites.length);
    await expect(page.locator('#essentials .section-number')).toHaveText('03');
    await expect(page.locator('#essentials h2')).toHaveText('核心必备');
    await expect(page.locator('#essentials .website-card')).toHaveCount(essentialSites.length);
    await expect(page.locator('#websites .section-number')).toHaveText('04');
    await expect(page.locator('#websites .website-card')).toHaveCount(
      expectedSiteCount - dailySites.length - essentialSites.length,
    );
    for (const site of dailySites) {
      await expect(page.locator(`#daily-picks [data-site-id="${site.id}"]`)).toHaveCount(1);
      await expect(page.locator(`#essentials [data-site-id="${site.id}"]`)).toHaveCount(0);
      await expect(page.locator(`#websites [data-site-id="${site.id}"]`)).toHaveCount(0);
    }
    for (const site of essentialSites) {
      await expect(page.locator(`#essentials [data-site-id="${site.id}"]`)).toHaveCount(1);
      await expect(page.locator(`#websites [data-site-id="${site.id}"]`)).toHaveCount(0);
    }

    // Proxy plane icon only on sites flagged needsProxy, left of the language badge
    await expect(page.locator('.proxy-badge')).toHaveCount(proxySites.length);
    await expect(page.locator('[data-site-id="lakemem0ry-poe2-tools"] .proxy-badge')).toHaveCount(
      1,
    );
    for (const site of proxySites) {
      const badges = page.locator(`[data-site-id="${site.id}"] .card-badges`);
      await expect(badges.locator('.proxy-badge')).toHaveCount(1);
      const proxyBox = await badges.locator('.proxy-badge').boundingBox();
      const langBox = await badges.locator('.language-badge').boundingBox();
      expect(proxyBox!.x + proxyBox!.width).toBeLessThanOrEqual(langBox!.x + 1);
    }
    await expect(page.locator('[data-site-id="poe2db"] .proxy-badge')).toHaveCount(0);

    // No horizontal overflow on desktop or mobile
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.screenshot({
      path: path.join(shotDir, `${testInfo.project.name}-home.png`),
      fullPage: false,
    });
    if (testInfo.project.name === 'desktop' && proxySites[0]) {
      await page
        .locator(`[data-site-id="${proxySites[0].id}"]`)
        .screenshot({ path: path.join(shotDir, 'desktop-proxy-card.png') });
    }

    // 2. Scope filter (china) — default groups collapse during active filter
    await page.locator('[data-scope-filter="china"]').click();
    await expect(page.locator('#filter-feedback')).toBeVisible();
    await expect(page.locator('#daily-picks')).toHaveCount(0);
    await expect(page.locator('#essentials')).toHaveCount(0);
    await expect(page.locator('[data-site-id="yile-filter"]')).toBeVisible();
    await expect(page.locator('[data-site-id="poe2-official"]')).toHaveCount(0);

    // 3. Topic filter (expand on mobile first)
    if (testInfo.project.name === 'mobile') {
      const toggle = page.locator('#btn-toggle-topics');
      await expect(toggle).toBeVisible();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    }
    await page.locator('[data-topic-filter="filters"]').click();
    await expect(page.locator('[data-site-id="yile-filter"]')).toBeVisible();
    await expect(page.locator('#filter-summary')).toContainText('当前匹配');

    // 4. Search filter + reset — default groups restore on reset
    await page.locator('#btn-reset-filters').click();
    await expect(page.locator('#filter-feedback')).toBeHidden();
    await expect(page.locator('#daily-picks .website-card')).toHaveCount(dailySites.length);
    await expect(page.locator('#essentials .website-card')).toHaveCount(essentialSites.length);
    await expect(page.locator('#directory-panel .website-card')).toHaveCount(expectedSiteCount);

    await page.locator('#site-search-input').fill('编年史');
    await expect(page.locator('#directory-panel .website-card')).toHaveCount(1);
    await expect(page.locator('#directory-panel .website-card').first()).toHaveAttribute(
      'data-site-id',
      'poe2db',
    );
    await page.locator('#btn-reset-filters').click();
    await expect(page.locator('#directory-panel .website-card')).toHaveCount(expectedSiteCount);
  });

  test('restores legacy localStorage contract, toggles favorites/card size', async ({ page }) => {
    // Seed legacy poe2.page.navigation.v1 before navigation
    await page.addInitScript(() => {
      if (!window.localStorage.getItem('poe2.page.navigation.v1')) {
        window.localStorage.setItem(
          'poe2.page.navigation.v1',
          JSON.stringify({
            version: 1,
            size: 'large',
            favorites: ['poe2db', 'custom:legacy-1'],
            websites: [
              {
                id: 'custom:legacy-1',
                title: '旧版个人笔记',
                url: 'https://example.org/poe2-legacy',
                description: '保留旧版浏览器个人存档',
                language: 'zh-Hans',
                serverScope: 'universal',
                topics: ['builds'],
              },
            ],
          }),
        );
      }
    });

    await page.goto('/');

    // Legacy size + favorites + custom site restored cleanly
    await expect(page.locator('#poe2-app-root')).toHaveAttribute('data-card-size', 'large');
    await expect(page.locator('#favorites .website-card')).toHaveCount(2);
    await expect(page.locator('#favorites [data-site-id="poe2db"]')).toBeVisible();
    await expect(page.locator('#favorites [data-site-id="custom:legacy-1"]')).toBeVisible();

    // Switch card size to small and verify persistence
    await page.locator('[data-card-size-btn="small"]').click();
    await expect(page.locator('#poe2-app-root')).toHaveAttribute('data-card-size', 'small');
    const storedAfterSize = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('poe2.page.navigation.v1') || '{}'),
    );
    expect(storedAfterSize.size).toBe('small');

    // Toggle favorite on cnpoe
    await page.locator('[data-toggle-fav="cnpoe"]').click();
    await expect(page.locator('#favorites [data-site-id="cnpoe"]')).toBeVisible();
  });

  test('contact modal displays configured Email, Turnstile widget, and Bilibili/GitHub links', async ({
    page,
  }, testInfo) => {
    await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    });
    await page.goto('/');
    await page.locator('[data-open-contact]').first().click();

    const dialog = page.locator('#dialog-contact');
    await expect(dialog).toBeVisible();
    await expect(page.locator('#contact-submit-btn')).toBeEnabled();
    await expect(dialog.locator('a[href="mailto:mo.k3@outlook.com"]')).toBeVisible();
    await expect(dialog.locator('#contact-turnstile-widget')).toHaveAttribute(
      'data-sitekey',
      '0x4AAAAAAGY_o2ZhdXv-UG_Q',
    );
    await expect(dialog).toContainText('B站:墨客Mok3');
    await expect(dialog.locator('a[href="https://space.bilibili.com/143541859"]')).toBeVisible();
    await expect(dialog.locator('a[href="https://github.com/Xinfei-Li/poe2-page"]')).toBeVisible();

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: path.join(shotDir, 'desktop-contact-configured.png') });
    }

    // Keyboard Escape closes the native contact dialog cleanly
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('contact modal validates all five categories and handles mocked 200, 429, and 502 responses without sending real mail', async ({
    page,
  }, testInfo) => {
    await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `window.turnstile = {
          render: function(el, opts) {
            el.textContent = '[Mock Turnstile Verified]';
            setTimeout(function() { opts.callback('mock-turnstile-token-e2e'); }, 10);
            return 'mock-widget-1';
          },
          reset: function() {}
        };`,
      });
    });

    const receivedBodies: Record<string, unknown>[] = [];
    let nextContactResponse: {
      status: number;
      body: Record<string, unknown>;
      headers?: Record<string, string>;
    } = {
      status: 200,
      body: { ok: true },
    };

    await page.route('**/api/contact', async (route) => {
      receivedBodies.push(route.request().postDataJSON());
      await route.fulfill({
        status: nextContactResponse.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...(nextContactResponse.headers ?? {}),
        },
        body: JSON.stringify(nextContactResponse.body),
      });
    });

    await page.goto('/');
    await page.locator('[data-open-contact]').first().click();
    await expect(page.locator('#dialog-contact')).toBeVisible();
    await expect(page.locator('#contact-turnstile-widget')).toContainText(
      '[Mock Turnstile Verified]',
    );

    // Cycle all 5 categories
    for (const cat of ['bug', 'share-site', 'broken-link', 'suggestion', 'other']) {
      const btn = page.locator(`[data-contact-category="${cat}"]`);
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
      const siteFields = page.locator('#contact-site-fields');
      if (cat === 'share-site' || cat === 'broken-link') {
        await expect(siteFields).toBeVisible();
      } else {
        await expect(siteFields).toBeHidden();
      }
    }

    // Validation: share-site requires valid public URL & >= 10 chars
    await page.locator('[data-contact-category="share-site"]').click();
    await page.locator('#contact-website-name').fill('测试工具站');
    await page.locator('#contact-website-url').fill('http://127.0.0.1/private');
    await page.locator('#contact-message').fill('推荐一个非常实用的流放之路2资料站。');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-feedback')).toContainText('有效的公开 http/https 网址');
    expect(receivedBodies.length).toBe(0);

    // Valid submit -> mocked 200 ok
    await page.locator('#contact-website-url').fill('https://poe2db.tw/cn/');
    await page.locator('#contact-reply-email').fill('player@example.net');
    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: path.join(shotDir, 'desktop-contact-filled.png') });
    }
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-feedback')).toContainText('留言已私密发送给站长');
    expect(receivedBodies.length).toBe(1);
    expect(receivedBodies[0]).toMatchObject({
      category: 'share-site',
      websiteName: '测试工具站',
      websiteUrl: 'https://poe2db.tw/cn/',
      replyEmail: 'player@example.net',
      turnstileToken: 'mock-turnstile-token-e2e',
    });

    // Mocked 429 rate-limit response
    nextContactResponse = {
      status: 429,
      headers: { 'Retry-After': '60' },
      body: { ok: false, code: 'RATE_LIMITED', message: '提交过于频繁，请 1 分钟后再试。' },
    };
    await page.locator('[data-contact-category="bug"]').click();
    await page.locator('#contact-message').fill('测试限流错误反馈展示是否清晰准确。');
    // Re-trigger mock token after form reset
    await page.locator('[data-close-dialog]').first().click();
    await page.locator('[data-open-contact]').first().click();
    await page.evaluate(() => {
      // Simulate fresh Turnstile verification callback on reopened modal
      window.turnstile?.render(document.getElementById('contact-turnstile-widget')!, {
        callback: () => {},
      });
    });
    // Wait: submit requires token from home-app's callback; test 429/502 via direct page reload so Turnstile callback re-fires cleanly
    await page.reload();
    await page.locator('[data-open-contact]').first().click();
    await expect(page.locator('#contact-turnstile-widget')).toContainText(
      '[Mock Turnstile Verified]',
    );
    await page.locator('#contact-message').fill('测试限流错误反馈展示是否清晰准确。');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-feedback')).toContainText('提交过于频繁');

    // Mocked 502 delivery failure (must never fake success)
    nextContactResponse = {
      status: 502,
      body: { ok: false, code: 'EMAIL_DELIVERY_FAILED', message: '消息发送失败，请稍后重试。' },
    };
    await page.reload();
    await page.locator('[data-open-contact]').first().click();
    await expect(page.locator('#contact-turnstile-widget')).toContainText(
      '[Mock Turnstile Verified]',
    );
    await page.locator('#contact-message').fill('测试邮件发送失败时的错误提示。');
    await page.locator('#contact-submit-btn').click();
    await expect(page.locator('#contact-feedback')).toContainText('消息发送失败');
  });

  test('Decap CMS /admin/ loads monitoring bar + config.yml and completes real postMessage OAuth handshake fixture', async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    const origin = new URL(baseURL!).origin;

    // Stub unpkg CDN script so local offline/sandboxed E2E is deterministic
    await page.route('https://unpkg.com/decap-cms@*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: 'window.__decapLoaded = true;',
      });
    });

    await page.goto('/admin');
    await expect(page.locator('link[rel="cms-config-url"]')).toHaveAttribute(
      'href',
      '/admin/config.yml',
    );
    await expect(page.locator('.poe2-admin-bar')).toBeVisible();
    await expect(page.locator('a[href*="web-analytics"]')).toBeVisible();
    await expect(page.locator('a[href*="observability"]')).toBeVisible();
    await expect(page.locator('#local-safety-banner')).toBeVisible();

    const configRes = await page.request.get('/admin/config.yml');
    expect(configRes.status()).toBe(200);
    const configText = await configRes.text();
    expect(configText).toContain('auth_endpoint: /api/cms/auth');
    expect(configText).not.toMatch(/client_secret/i);

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: path.join(shotDir, 'desktop-admin.png') });
    }

    // Exercise REAL src/server/cms-oauth.ts handshake HTML in a real browser popup window
    const testOAuthEnv = {
      GITHUB_OAUTH_CLIENT_ID: 'e2e-client-id',
      GITHUB_OAUTH_CLIENT_SECRET: 'e2e-client-secret',
      CMS_ALLOWED_ORIGIN: origin,
      CMS_GITHUB_REPO: 'Xinfei-Li/poe2-page',
      CMS_GITHUB_SCOPE: 'public_repo',
    };
    const authRes = await handleCmsAuth(new Request(`${origin}/api/cms/auth`), testOAuthEnv);
    expect(authRes.status).toBe(302);
    const stateCookie = (authRes.headers.get('set-cookie') || '').split(';')[0];
    const state = new URL(authRes.headers.get('location') || '').searchParams.get('state') || '';

    const callbackRes = await handleCmsCallback(
      new Request(`${origin}/api/cms/callback?code=e2e_code&state=${encodeURIComponent(state)}`, {
        headers: { Cookie: stateCookie },
      }),
      testOAuthEnv,
      {
        fetchImpl: async (url) => {
          if (String(url).includes('access_token')) {
            return new Response(JSON.stringify({ access_token: 'gho_e2e_fixture_token' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(
            JSON.stringify({
              full_name: 'Xinfei-Li/poe2-page',
              permissions: { push: true, admin: false },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );
    expect(callbackRes.status).toBe(200);
    const callbackHtml = await callbackRes.text();

    await context.route('**/__e2e-oauth-callback-fixture', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': callbackRes.headers.get('content-security-policy') || '',
        },
        body: callbackHtml,
      });
    });

    const receivedTokenMessage = await page.evaluate(() => {
      return new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('OAuth handshake timeout')), 5000);
        function onMsg(event: MessageEvent) {
          if (event.origin !== window.location.origin) return;
          if (event.data === 'authorizing:github') {
            (event.source as Window)?.postMessage('authorizing:github', event.origin);
          } else if (
            typeof event.data === 'string' &&
            event.data.startsWith('authorization:github:')
          ) {
            clearTimeout(timeout);
            window.removeEventListener('message', onMsg);
            resolve(event.data);
          }
        }
        window.addEventListener('message', onMsg);
        window.open('/__e2e-oauth-callback-fixture', 'oauth-e2e', 'width=500,height=600');
      });
    });

    expect(receivedTokenMessage).toBe(
      'authorization:github:success:{"token":"gho_e2e_fixture_token","provider":"github"}',
    );

    // Also verify non-collaborator 403 error handshake never leaks token in browser popup
    const authRes2 = await handleCmsAuth(new Request(`${origin}/api/cms/auth`), testOAuthEnv);
    const stateCookie2 = (authRes2.headers.get('set-cookie') || '').split(';')[0];
    const state2 = new URL(authRes2.headers.get('location') || '').searchParams.get('state') || '';
    const deniedRes = await handleCmsCallback(
      new Request(
        `${origin}/api/cms/callback?code=e2e_denied&state=${encodeURIComponent(state2)}`,
        {
          headers: { Cookie: stateCookie2 },
        },
      ),
      testOAuthEnv,
      {
        fetchImpl: async (url) => {
          if (String(url).includes('access_token')) {
            return new Response(JSON.stringify({ access_token: 'gho_never_leak_this' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(
            JSON.stringify({
              full_name: 'Xinfei-Li/poe2-page',
              permissions: { pull: true, push: false, admin: false },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );
    expect(deniedRes.status).toBe(403);
    const deniedHtml = await deniedRes.text();
    await context.route('**/__e2e-oauth-denied-fixture', async (route) => {
      await route.fulfill({
        status: 403,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': deniedRes.headers.get('content-security-policy') || '',
        },
        body: deniedHtml,
      });
    });
    const deniedMessage = await page.evaluate(() => {
      return new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Denied OAuth handshake timeout')), 5000);
        function onMsg(event: MessageEvent) {
          if (event.origin !== window.location.origin) return;
          if (event.data === 'authorizing:github') {
            (event.source as Window)?.postMessage('authorizing:github', event.origin);
          } else if (
            typeof event.data === 'string' &&
            event.data.startsWith('authorization:github:')
          ) {
            clearTimeout(timeout);
            window.removeEventListener('message', onMsg);
            resolve(event.data);
          }
        }
        window.addEventListener('message', onMsg);
        window.open('/__e2e-oauth-denied-fixture', 'oauth-e2e-denied', 'width=500,height=600');
      });
    });
    expect(deniedMessage).toContain('authorization:github:error:');
    expect(deniedMessage).not.toContain('gho_never_leak_this');
  });

  test('enforces poe2.page domain boundary, Scheme A 404 isolation, and fail-closed 503 APIs on local wrangler dev', async ({
    request,
  }) => {
    for (const retiredOrSeparated of [
      '/xinfei',
      '/xinfei/',
      '/portal-assets/portal.css',
      '/market/',
      '/_market/',
      '/atlas/',
      '/poe2_leveling_guide.html',
      '/api/guestbook',
      '/api/guestbook/admin',
    ]) {
      const res = await request.get(retiredOrSeparated);
      expect(res.status(), retiredOrSeparated).toBe(404);
    }

    expect((await request.get('/api/cms/auth', { maxRedirects: 0 })).status()).toBe(503);
    expect((await request.get('/api/cms/callback', { maxRedirects: 0 })).status()).toBe(503);
    expect((await request.get('/api/contact')).status()).toBe(405);

    const crossOrigin = await request.post('/api/contact', {
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      data: { category: 'bug', message: '这是一条超过十个字的测试反馈。', turnstileToken: 'tok' },
    });
    expect(crossOrigin.status()).toBe(403);

    const unconfigured = await request.post('/api/contact', {
      headers: { Origin: 'https://poe2.page', 'Content-Type': 'application/json' },
      data: { category: 'bug', message: '这是一条超过十个字的测试反馈。', turnstileToken: 'tok' },
    });
    expect(unconfigured.status()).toBe(503);
    expect((await unconfigured.json()).code).toBe('CONTACT_NOT_CONFIGURED');
  });
});
