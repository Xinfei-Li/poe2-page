import type { Route } from '@playwright/test';
import { test, expect } from './fixtures';

const catalogPath = '**/market/api/navigation/catalog';
const cacheKey = 'poe2.page.public-catalog.v1';
const maxAge = 24 * 60 * 60 * 1000;
const site = {
  id: 'cache-browser-test',
  title: '公共目录缓存验收',
  url: 'https://example.com/cache-test',
  description: '只在本地浏览器验收',
  language: 'zh-Hans',
  category: '工具',
  mark: '缓',
  section: 'websites',
  position: 1,
  hidden: false,
};

test('old cached tools and saved favorites stay unlisted during offline use without erasing the personal archive', async ({
  page,
}) => {
  const ids = ['tool-trade', 'tool-atlas', 'tool-leveling'];
  const personal = JSON.stringify({
    version: 1,
    size: 'medium',
    favorites: [...ids, site.id],
    websites: [],
  });
  await page.addInitScript(
    ({ key, value, tools, preferences }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          cachedAt: Date.now(),
          sites: [value, ...tools.map((id) => ({ ...value, id, title: id, section: 'tools' }))],
        }),
      );
      localStorage.setItem('poe2.page.navigation.v1', preferences);
    },
    { key: cacheKey, value: site, tools: ids, preferences: personal },
  );
  await page.route(catalogPath, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert', { name: '网站目录加载失败' })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: '最爱的网站', exact: true })
      .getByRole('link', { name: site.title, exact: true }),
  ).toBeVisible();
  for (const id of ids) await expect(page.locator(`article[data-site-id="${id}"]`)).toHaveCount(0);
  await expect(page.locator('#tools, a[href="#tools"]')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('poe2.page.navigation.v1'))).toBe(personal);
});

test('recent cache remains usable during refresh and failure, then an empty success removes it', async ({
  page,
}) => {
  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, cachedAt: Date.now() - 1000, sites: [value] }),
      );
      localStorage.setItem(
        'poe2.page.navigation.v1',
        JSON.stringify({ version: 1, size: 'small', favorites: [value.id], websites: [] }),
      );
    },
    { key: cacheKey, value: site },
  );
  let first: Route | undefined;
  let requests = 0;
  await page.route(catalogPath, async (route) => {
    requests++;
    if (requests === 1) first = route;
    else await route.fulfill({ json: { sites: [] } });
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await expect.poll(() => Boolean(first)).toBe(true);
  await first!.abort();
  await expect(page.getByRole('alert', { name: '网站目录加载失败' })).toBeVisible();
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重试加载目录', exact: true }).click();
  await expect(page.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
  const saved = await page.evaluate(
    (key) => ({
      catalog: JSON.parse(localStorage.getItem(key)!),
      personal: JSON.parse(localStorage.getItem('poe2.page.navigation.v1')!),
    }),
    cacheKey,
  );
  expect(saved.catalog.sites).toEqual([]);
  expect(saved.personal.favorites).toEqual([site.id]);
});

for (const invalid of ['expired', 'future', 'corrupt']) {
  test(`${invalid} cache cannot resurrect default catalog cards when offline`, async ({ page }) => {
    await page.route(catalogPath, (route) => route.abort());
    await page.addInitScript(
      ({ key, value, invalidValue, ttl }) => {
        localStorage.setItem(
          key,
          invalidValue === 'corrupt'
            ? '{'
            : JSON.stringify({
                version: 1,
                cachedAt: Date.now() + (invalidValue === 'future' ? ttl : -ttl),
                sites: [value],
              }),
        );
      },
      { key: cacheKey, value: site, invalidValue: invalid, ttl: maxAge },
    );
    await page.goto('/');
    await expect(page.getByRole('alert', { name: '网站目录加载失败' })).toBeVisible();
    await expect(page.locator('.website-card')).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), cacheKey)).toBeNull();
  });
}

test('cached cards expire while the page is left open and failed refresh cannot retain them', async ({
  page,
}) => {
  const clockStart = new Date('2026-10-10T00:00:00.000Z');
  await page.clock.install({ time: clockStart });
  // Keep the one-second cache window intact while a slow CI page loads.
  await page.clock.pauseAt(new Date(clockStart.getTime() + 60_000));
  await page.addInitScript(
    ({ key, value, ttl }) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, cachedAt: Date.now() - ttl + 1000, sites: [value] }),
      );
    },
    { key: cacheKey, value: site, ttl: maxAge },
  );
  await page.route(catalogPath, (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await page.clock.fastForward(1500);
  await expect(page.locator('.website-card')).toHaveCount(0);
  await expect(page.getByRole('alert', { name: '网站目录加载失败' })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), cacheKey)).toBeNull();
});

test('network catalog is usable when browser storage is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage denied for test');
      },
    });
  });
  await page.route(catalogPath, (route) => route.fulfill({ json: { sites: [site] } }));
  await page.goto('/');
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await expect(page.getByRole('alert', { name: '网站目录加载失败' })).toHaveCount(0);
});

test('an aborted older refresh cannot replace the latest successful directory', async ({
  page,
}) => {
  const requests: Route[] = [];
  await page.route(catalogPath, (route) => {
    requests.push(route);
  });
  await page.goto('/');
  await expect.poll(() => requests.length).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => requests.length).toBe(2);
  const latest = { ...site, title: '更新后的公共目录' };
  await requests[1].fulfill({ json: { sites: [latest] } });
  await expect(page.getByRole('link', { name: latest.title, exact: true })).toBeVisible();
  await requests[0].fulfill({ json: { sites: [site] } }).catch(() => {});
  await expect(page.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).sites[0].title, cacheKey),
  ).toBe(latest.title);
});
