import { randomUUID } from 'node:crypto';
import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

const submissionPath = '/market/api/navigation/submissions';
const storageKey = 'poe2.page.navigation.v1';
type Language = 'zh-Hant' | 'zh-Hans' | 'en' | 'all';

function website(label: string) {
  const id = randomUUID();
  return {
    title: `E2E ${label} ${id.slice(0, 8)}`,
    url: `https://example.com/navigation-${id}`,
    description: '仅用于本地导航验收',
    language: 'zh-Hans' as Language,
  };
}

async function addWebsite(
  page: Page,
  site: ReturnType<typeof website>,
  { favorite = true, waitForSubmission = true } = {},
) {
  await page.getByRole('button', { name: '新增网站', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增网站', exact: true });
  await dialog.getByLabel('网站名称', { exact: true }).fill(site.title);
  await dialog.getByLabel('网站网址', { exact: true }).fill(site.url);
  await dialog.getByRole('combobox', { name: '网站语言', exact: true }).selectOption(site.language);
  await dialog.getByLabel(/^简介/).fill(site.description);
  const favoriteCheckbox = dialog.getByRole('checkbox', { name: '同时设为最爱', exact: true });
  await expect(favoriteCheckbox).toBeChecked();
  await favoriteCheckbox.setChecked(favorite);
  const submitted = waitForSubmission
    ? page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === submissionPath &&
          response.request().method() === 'POST',
      )
    : null;
  await dialog.getByRole('button', { name: '添加网站', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  if (submitted) {
    const response = await submitted;
    expect(response.ok(), 'A local addition reaches the isolated admin inbox').toBe(true);
  }
  const section = page.getByRole('region', {
    name: favorite ? '最爱的网站' : '常用网站',
    exact: true,
  });
  await expect(section.getByRole('link', { name: site.title, exact: true })).toHaveAttribute(
    'href',
    site.url,
  );
}

async function withIndependentVisitor(
  browser: Browser,
  baseURL: string | undefined,
  use: (visitor: Page) => Promise<void>,
) {
  if (baseURL !== 'http://127.0.0.1:8795') throw new Error('Local acceptance only.');
  const context = await browser.newContext({ baseURL });
  const failures: string[] = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.hostname === 'fonts.googleapis.com') {
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    }
    if (['www.googletagmanager.com', 'www.google-analytics.com'].includes(url.hostname)) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    }
    failures.push(`Unexpected external request: ${url.origin}${url.pathname}`);
    await route.abort();
  });
  const visitor = await context.newPage();
  visitor.on('pageerror', (error) => failures.push(error.message));
  visitor.on('response', (response) => {
    if (response.status() >= 500) failures.push(`${response.status()} ${response.url()}`);
  });
  try {
    await visitor.goto('/');
    await use(visitor);
    expect(failures).toEqual([]);
  } finally {
    await context.close();
  }
}

async function loginToInbox(page: Page) {
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!password) throw new Error('Missing disposable E2E password.');
  await page.goto('/market/navigation-admin');
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === '/market/login' &&
      url.searchParams.get('next') === '/market/navigation-admin',
  );
  await expect(page.getByRole('heading', { name: '站长登录', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '网站投稿管理', exact: true })).toHaveCount(0);
  await page.getByLabel('管理密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/market\/navigation-admin$/);
  await expect(page.getByRole('heading', { name: '网站投稿管理', exact: true })).toBeVisible();
}

test('favorites persist after reload and remain private to one browser', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/');
  const favorites = page.getByRole('region', { name: '最爱的网站', exact: true });
  await expect(favorites.getByRole('article')).toHaveCount(0);
  await page.getByRole('button', { name: '设为最爱：官方交易', exact: true }).click();
  await expect(favorites.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
  await expect(
    favorites.getByRole('button', { name: '取消最爱：官方交易', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(favorites.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    await expect(
      visitor.getByRole('region', { name: '最爱的网站', exact: true }).getByRole('article'),
    ).toHaveCount(0);
    await expect(
      visitor.getByRole('button', { name: '设为最爱：官方交易', exact: true }),
    ).toBeVisible();
  });
  await favorites.getByRole('button', { name: '取消最爱：官方交易', exact: true }).click();
  await page.reload();
  await expect(favorites.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
});

test('toolbar card sizes change detail and tool columns directly and persist after reload', async ({
  page,
  isMobile,
}, testInfo) => {
  await page.goto('/');
  const card = page.locator('article[data-site-id="poe2-trade"]');
  const tool = page.locator('article[data-site-id="tool-trade"]');
  const sizes = page.getByRole('banner').getByRole('group', { name: '卡片大小', exact: true });
  await expect(sizes.getByRole('button')).toHaveCount(3);
  const heights: number[] = [];
  for (const [size, label] of [
    ['large', '大'],
    ['medium', '中'],
    ['small', '小'],
  ] as const) {
    const control = sizes.getByRole('button', { name: `${label}卡片`, exact: true });
    await expect(control.locator('svg')).toBeVisible();
    await control.click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(control).toHaveAttribute('aria-pressed', 'true');
    await expect(sizes.locator('button[aria-pressed="true"]')).toHaveCount(1);
    await expect(page.getByRole('main')).toHaveAttribute('data-card-size', size);
    await expect(card.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
    await expect(card.locator('.language-badge')).toHaveText('En');
    await expect(card.locator('.website-description')).toHaveCount(size === 'small' ? 0 : 1);
    await expect(card.locator('.website-domain')).toHaveCount(size === 'small' ? 0 : 1);
    await expect(card.locator('.website-category')).toHaveCount(size === 'large' ? 1 : 0);
    if (size === 'large') {
      await expect(tool.locator('.website-features')).toBeVisible();
      const features = tool.locator('.website-features li');
      expect(await features.count()).toBeGreaterThanOrEqual(2);
      for (const feature of await features.all()) {
        await expect(feature).toBeVisible();
        await expect(feature).not.toHaveText('');
      }
      await expect(tool.locator('.website-artwork svg')).toBeVisible();
      await expect(tool.locator('.website-category')).toBeVisible();
    } else {
      await expect(tool.locator('.website-features')).toHaveCount(0);
      await expect(tool.locator('.website-artwork')).toHaveCount(0);
    }
    const toolColumns = await page
      .getByRole('region', { name: '工具目录', exact: true })
      .getByRole('article')
      .evaluateAll(
        (cards) => new Set(cards.map((item) => Math.round(item.getBoundingClientRect().left))).size,
      );
    expect(toolColumns).toBe(isMobile ? (size === 'small' ? 2 : 1) : size === 'small' ? 4 : 2);
    const bounds = await card.boundingBox();
    expect(bounds).not.toBeNull();
    heights.push(bounds!.height);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1);
    await page.screenshot({
      path: testInfo.outputPath(`navigation-${size}.png`),
      animations: 'disabled',
    });
    if (!isMobile && size === 'large') {
      await page.getByRole('region', { name: '工具目录', exact: true }).screenshot({
        path: testInfo.outputPath('tools-large.png'),
        animations: 'disabled',
      });
    }
    await page.reload();
    await expect(page.getByRole('main')).toHaveAttribute('data-card-size', size);
    await expect(control).toHaveAttribute('aria-pressed', 'true');
  }
  expect(heights[0]).toBeGreaterThan(heights[1]);
  expect(heights[1]).toBeGreaterThan(heights[2]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(sizes.getByRole('button', { name: '小卡片', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('unsafe website URLs are rejected without storing or submitting them', async ({ page }) => {
  let submissions = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === submissionPath && request.method() === 'POST') {
      submissions++;
    }
  });
  await page.goto('/');
  const before = await page.getByRole('article').count();
  await page.getByRole('button', { name: '新增网站', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增网站', exact: true });
  await dialog.getByLabel('网站名称', { exact: true }).fill('不应保存的链接');
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,unsafe',
    'https://user:secret@example.com',
  ]) {
    await dialog.getByLabel('网站网址', { exact: true }).fill(url);
    await dialog.getByRole('button', { name: '添加网站', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('http');
    await expect(dialog).toBeVisible();
  }
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  expect(submissions).toBe(0);
  await expect(page.getByRole('article')).toHaveCount(before);
  await expect(page.getByRole('link', { name: '不应保存的链接', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('article')).toHaveCount(before);
});

test('personal additions stay private while admins can review and delete inbox records', async ({
  page,
  browser,
  baseURL,
}) => {
  const site = website('站长收件箱');
  await page.goto('/');
  await addWebsite(page, site);
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: '最爱的网站', exact: true })
      .getByRole('link', { name: site.title, exact: true }),
  ).toBeVisible();
  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    await expect(visitor.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
    const denied = await visitor.request.get(submissionPath);
    expect(denied.status()).toBe(403);
    expect(await denied.text()).not.toContain(site.url);
  });
  await loginToInbox(page);
  const record = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: site.title, exact: true }),
  });
  await expect(record).toContainText(site.url);
  await expect(record).toContainText(site.description);
  await record.getByRole('button', { name: '标为已查看', exact: true }).click();
  const filters = page.getByRole('group', { name: '按记录状态筛选', exact: true });
  await filters.getByRole('button', { name: '已查看', exact: true }).click();
  await expect(record).toBeVisible();
  await page.reload();
  await filters.getByRole('button', { name: '已查看', exact: true }).click();
  await expect(record).toBeVisible();
  await record.getByRole('button', { name: '删除', exact: true }).click();
  await record
    .getByRole('group', { name: '确认删除记录', exact: true })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(record).toHaveCount(0);
  await page.reload();
  await filters.getByRole('button', { name: '全部', exact: true }).click();
  await expect(record).toHaveCount(0);
  await page.goto('/');
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
});

test('removing a personal website does not remove another browsers copy or built-in sites', async ({
  page,
  browser,
  baseURL,
}) => {
  const site = website('独立收藏');
  await page.goto('/');
  await addWebsite(page, site);
  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    await expect(visitor.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
    await addWebsite(visitor, site, { favorite: false });
    await page.getByRole('button', { name: `删除个人网站：${site.title}`, exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: '删除个人网站', exact: true });
    await expect(confirmation).toContainText(site.title);
    await confirmation.getByRole('button', { name: '取消', exact: true }).click();
    await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
    await page.getByRole('button', { name: `删除个人网站：${site.title}`, exact: true }).click();
    await confirmation.getByRole('button', { name: '确认删除', exact: true }).click();
    await expect(page.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
    await visitor.reload();
    await expect(visitor.getByRole('link', { name: site.title, exact: true })).toBeVisible();
    await expect(
      visitor
        .getByRole('region', { name: '最爱的网站', exact: true })
        .getByRole('link', { name: site.title, exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: '删除个人网站：官方交易', exact: true }),
    ).toHaveCount(0);
  });
});

test('custom websites display the selected language badge after reload', async ({ page }) => {
  await page.goto('/');
  const sites = [];
  for (const [language, badge] of [
    ['zh-Hant', '繁'],
    ['zh-Hans', '简'],
    ['en', 'En'],
    ['all', '全'],
  ] as const) {
    const site = { ...website(`语言${badge}`), language };
    await addWebsite(page, site, { favorite: false });
    sites.push({ ...site, badge });
  }
  await page.reload();
  for (const site of sites) {
    const card = page.getByRole('article').filter({
      has: page.getByRole('link', { name: site.title, exact: true }),
    });
    await expect(card.locator('.language-badge')).toHaveText(site.badge);
    await expect(card.getByRole('link', { name: site.title, exact: true })).toHaveAttribute(
      'target',
      '_blank',
    );
    await expect(card.getByRole('link', { name: site.title, exact: true })).toHaveAttribute(
      'rel',
      /noopener/,
    );
  }
});

test('failed submission preserves the personal website and can be retried on the homepage', async ({
  page,
}) => {
  const site = website('稍后提交');
  await page.goto('/');
  await page.route(`**${submissionPath}`, (route) => route.abort('failed'));
  await addWebsite(page, site, { waitForSubmission: false });
  await expect(page.getByRole('status')).toContainText('未送达站长');
  await page.reload();
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await page.unroute(`**${submissionPath}`);
  const pending = page.getByRole('main').getByRole('region', { name: '待提交网站', exact: true });
  await expect(pending).toContainText('1 个网站尚未提交给站长');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const submitted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === submissionPath && response.request().method() === 'POST',
  );
  await pending.getByRole('button', { name: '重试提交', exact: true }).click();
  expect((await submitted).ok()).toBe(true);
  await expect(pending).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await expect(pending).toHaveCount(0);
  await expect(page.getByRole('button', { name: '重试提交', exact: true })).toHaveCount(0);
});

test('a damaged local navigation archive leaves built-in navigation usable and retains original data', async ({
  page,
}) => {
  const damaged = '{"version":1,"websites":';
  await page.goto('/');
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), {
    key: storageKey,
    raw: damaged,
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Poe2.page', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('尚未修改原始数据');
  await expect(page.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: '最爱的网站', exact: true }).getByRole('article'),
  ).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe(damaged);
});

test('a browser storage failure keeps the add form open and never submits the unsaved website', async ({
  page,
}) => {
  const site = website('存储已满');
  let submissions = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === submissionPath && request.method() === 'POST') {
      submissions++;
    }
  });
  await page.addInitScript((key) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === window.localStorage && name === key) {
        throw new DOMException('Synthetic storage quota exceeded', 'QuotaExceededError');
      }
      setItem.call(this, name, value);
    };
  }, storageKey);
  await page.goto('/');
  await page.getByRole('button', { name: '新增网站', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增网站', exact: true });
  await dialog.getByLabel('网站名称', { exact: true }).fill(site.title);
  await dialog.getByLabel('网站网址', { exact: true }).fill(site.url);
  await dialog.getByRole('button', { name: '添加网站', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('浏览器无法保存');
  await expect(dialog.getByLabel('网站名称', { exact: true })).toHaveValue(site.title);
  await expect(dialog.getByLabel('网站网址', { exact: true })).toHaveValue(site.url);
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBeNull();
  expect(submissions).toBe(0);
  await page.reload();
  await expect(page.getByRole('link', { name: site.title, exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '官方交易', exact: true })).toBeVisible();
});
