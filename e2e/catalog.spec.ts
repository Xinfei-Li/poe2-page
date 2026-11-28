import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { loginToAdmin, withIndependentVisitor } from './helpers/navigation';

const catalogPath = '/market/api/navigation/catalog';
const adminPath = '/market/api/navigation/sites';
const submissionPath = '/market/api/navigation/submissions';

function sample(label: string) {
  const id = randomUUID();
  return { title: `验收${label} ${id.slice(0, 8)}`, url: `https://example.com/catalog-${id}` };
}

function record(page: Page, title: string) {
  return page
    .getByRole('region', { name: '公共网站卡片列表', exact: true })
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
}

async function fillNewCard(page: Page, site: ReturnType<typeof sample>) {
  await page.getByRole('button', { name: '新增公共卡片', exact: true }).click();
  const editor = page.getByRole('region', { name: '新增公共卡片', exact: true });
  await editor.getByLabel('网站名称', { exact: true }).fill(site.title);
  await editor.getByLabel('网站网址', { exact: true }).fill(site.url);
  await editor.getByLabel('简介', { exact: true }).fill('只在隔离的本地数据库验收');
  await editor.getByRole('combobox', { name: '网站语言', exact: true }).selectOption('zh-Hans');
  await editor.getByLabel('分类', { exact: true }).fill('验收工具');
  await editor.getByLabel('图标短字', { exact: true }).fill('验');
  await editor.getByLabel('作者标注', { exact: true }).fill('个人站 · 本地验收');
  await editor.getByLabel('功能要点', { exact: true }).fill('功能一\n功能二');
  return editor;
}

async function saveNewCard(page: Page, site: ReturnType<typeof sample>) {
  const editor = await fillNewCard(page, site);
  await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
  await expect(editor).not.toBeVisible();
  await expect(record(page, site.title)).toBeVisible();
}

async function deleteCard(page: Page, title: string) {
  const card = record(page, title);
  await card.getByRole('button', { name: '删除卡片', exact: true }).click();
  const confirmation = card.getByRole('group', { name: '确认删除公共卡片', exact: true });
  await confirmation.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(card).toHaveCount(0);
}

test('unlisted tool records explain their new entrance and cannot be made public from admin controls', async ({
  page,
}) => {
  await page.route(`**${adminPath}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    const ids = ['tool-trade', 'tool-atlas', 'tool-leveling'];
    await route.fulfill({
      response,
      json: {
        ...body,
        sites: body.sites.map((site: { id: string }) =>
          ids.includes(site.id) ? { ...site, hidden: false } : site,
        ),
      },
    });
  });
  await loginToAdmin(page);
  for (const title of ['市集存档', '异界天赋', '开荒指南']) {
    const card = record(page, title);
    await expect(card).toContainText('入口已移至 xinfei.li');
    await expect(card.locator('.submission-status')).toHaveText('已移出导航');
    await expect(card.getByRole('button', { name: '已移出导航', exact: true })).toBeDisabled();
    await card.getByRole('button', { name: '编辑', exact: true }).click();
    const editor = page.getByRole('region', { name: '编辑公共卡片', exact: true });
    await expect(editor.getByLabel('显示在公共目录', { exact: true })).not.toBeChecked();
    await expect(editor.getByLabel('显示在公共目录', { exact: true })).toBeDisabled();
    await expect(editor.getByRole('button', { name: '保存记录', exact: true })).toBeVisible();
    await editor.getByRole('button', { name: '取消编辑', exact: true }).click();
  }
});

test('admins publish, edit, reorder, hide and delete public cards without erasing visitor favorites', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const site = sample('目录管理');
  const neighbor = sample('目录排序');
  await loginToAdmin(page);
  await saveNewCard(page, site);
  await saveNewCard(page, neighbor);
  await record(page, neighbor.title).getByRole('button', { name: '上移', exact: true }).click();
  await expect
    .poll(async () => {
      const body = await (await page.request.get(catalogPath)).json();
      return (
        body.sites.findIndex((value: { title: string }) => value.title === neighbor.title) <
        body.sites.findIndex((value: { title: string }) => value.title === site.title)
      );
    })
    .toBe(true);

  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    await expect(visitor.getByRole('link', { name: site.title, exact: true })).toHaveAttribute(
      'href',
      site.url,
    );
    await visitor.getByRole('button', { name: `设为最爱：${site.title}`, exact: true }).click();
    const favorites = visitor.getByRole('region', { name: '最爱的网站', exact: true });
    await expect(favorites.getByRole('link', { name: site.title, exact: true })).toBeVisible();
    await record(page, site.title).getByRole('button', { name: '编辑', exact: true }).click();
    const editor = page.getByRole('region', { name: '编辑公共卡片', exact: true });
    const updated = { title: `${site.title} 已更新`, url: `${site.url}/updated` };
    await editor.getByLabel('网站名称', { exact: true }).fill(updated.title);
    await editor.getByLabel('网站网址', { exact: true }).fill(updated.url);
    await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
    await expect(editor).not.toBeVisible();
    await visitor.reload();
    await expect(favorites.getByRole('link', { name: updated.title, exact: true })).toHaveAttribute(
      'href',
      updated.url,
    );

    await record(page, updated.title).getByRole('button', { name: '隐藏', exact: true }).click();
    await expect(
      record(page, updated.title).getByRole('button', { name: '显示', exact: true }),
    ).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByRole('link', { name: updated.title, exact: true })).toHaveCount(0);
    const privateState = await visitor.evaluate(() =>
      JSON.parse(localStorage.getItem('poe2.page.navigation.v1')!),
    );
    expect(privateState.favorites.length).toBe(1);

    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出目录备份', exact: true }).click();
    const file = await (await downloaded).path();
    expect(file).not.toBeNull();
    const backup = JSON.parse(await readFile(file!, 'utf8'));
    expect(backup.version).toBe(1);
    expect(
      backup.sites.find((value: { title: string }) => value.title === updated.title).hidden,
    ).toBe(true);
    expect(backup).not.toHaveProperty('submissions');

    await record(page, updated.title).getByRole('button', { name: '显示', exact: true }).click();
    await expect(
      record(page, updated.title).getByRole('button', { name: '隐藏', exact: true }),
    ).toBeVisible();
    await visitor.reload();
    await expect(favorites.getByRole('link', { name: updated.title, exact: true })).toBeVisible();
    await deleteCard(page, updated.title);
    await visitor.reload();
    await expect(visitor.getByRole('link', { name: updated.title, exact: true })).toHaveCount(0);
  });
  await deleteCard(page, neighbor.title);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('navigation-catalog-admin.png') });
});

test('a user recommendation becomes public only after an administrator reviews and publishes the card', async ({
  page,
  browser,
  baseURL,
}) => {
  const site = sample('推荐发布');
  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    await visitor.getByRole('button', { name: '新增网站', exact: true }).click();
    const add = visitor.getByRole('dialog', { name: '新增网站', exact: true });
    await add.getByLabel('网站名称', { exact: true }).fill(site.title);
    await add.getByLabel('网站网址', { exact: true }).fill(site.url);
    const submitted = visitor.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === submissionPath &&
        response.request().method() === 'POST',
    );
    await add.getByRole('button', { name: '添加网站', exact: true }).click();
    expect((await submitted).status()).toBe(202);
    await loginToAdmin(page);
    await page.getByRole('tab', { name: '用户推荐', exact: true }).click();
    const inbox = page.getByRole('region', { name: '网站投稿列表', exact: true });
    const recommendation = inbox
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: site.title, exact: true }) });
    await recommendation.getByRole('button', { name: '加入公共目录', exact: true }).click();
    const editor = page.getByRole('region', { name: '新增公共卡片', exact: true });
    await expect(editor.getByLabel('网站名称', { exact: true })).toHaveValue(site.title);
    await expect(editor.getByLabel('网站网址', { exact: true })).toHaveValue(site.url);
    const before = await (await visitor.request.get(catalogPath)).json();
    expect(before.sites.some((value: { url: string }) => value.url === site.url)).toBe(false);
    await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
    await expect(record(page, site.title)).toBeVisible();
    const after = await (await visitor.request.get(catalogPath)).json();
    expect(after.sites.some((value: { url: string }) => value.url === site.url)).toBe(true);
    await deleteCard(page, site.title);
    await visitor.reload();
    await expect(
      visitor
        .getByRole('region', { name: '最爱的网站', exact: true })
        .getByRole('link', { name: site.title, exact: true }),
    ).toBeVisible();
    await page.getByRole('tab', { name: '用户推荐', exact: true }).click();
    await recommendation.getByRole('button', { name: '删除', exact: true }).click();
    await recommendation
      .getByRole('group', { name: '确认删除记录', exact: true })
      .getByRole('button', { name: '确认删除', exact: true })
      .click();
    await expect(recommendation).toHaveCount(0);
  });
});

test('a failed public-card save retains the editor and publishes nothing until a successful retry', async ({
  page,
}) => {
  const site = sample('发布重试');
  await loginToAdmin(page);
  const editor = await fillNewCard(page, site);
  await page.route(`**${adminPath}`, (route) =>
    route.request().method() === 'POST' ? route.abort('failed') : route.continue(),
  );
  await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
  await expect(editor.getByRole('alert')).toBeVisible();
  await expect(editor.getByLabel('网站名称', { exact: true })).toHaveValue(site.title);
  const before = await (await page.request.get(catalogPath)).json();
  expect(before.sites.some((value: { url: string }) => value.url === site.url)).toBe(false);
  await page.unroute(`**${adminPath}`);
  await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
  await expect(record(page, site.title)).toBeVisible();
  await deleteCard(page, site.title);
});

test('public visits and clicks update the protected aggregate analytics dashboard', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  await loginToAdmin(page);
  const path = '/market/api/navigation/analytics?days=1';
  // Chromium sends the Secure admin cookie to loopback HTTP; the Node API client does not.
  const snapshot = () =>
    page.evaluate(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Statistics request failed: ${response.status}`);
      return response.json();
    }, path);
  const before = await snapshot();
  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    expect((await visitor.request.get(path)).status()).toBe(403);
    const clicked = visitor.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === '/market/api/navigation/events' &&
        request.postDataJSON()?.type === 'click',
    );
    // Keep this acceptance test entirely local while verifying an outbound card click.
    await visitor
      .context()
      .route('https://www.pathofexile.com/trade2**', (route) =>
        route.fulfill({ body: 'Local outbound-link fixture' }),
      );
    const popup = visitor.waitForEvent('popup');
    await visitor.getByRole('link', { name: '官方交易', exact: true }).click();
    expect((await clicked).postDataJSON()).toEqual({ type: 'click', siteId: 'poe2-trade' });
    await (await popup).close();
    // A keepalive response can outlive its originating document. Verify the persisted
    // count before closing the visitor context instead of waiting on that old page.
    await expect
      .poll(async () => (await snapshot()).totalClicks)
      .toBeGreaterThan(before.totalClicks);
    await expect.poll(async () => (await snapshot()).totalViews).toBeGreaterThan(before.totalViews);
  });
  await page.getByRole('tab', { name: '访问统计', exact: true }).click();
  await expect(page.getByRole('heading', { name: '访问统计', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '今日', exact: true }).click();
  await expect(page.getByRole('region', { name: '统计概览', exact: true })).toContainText(
    '官方交易',
  );
  await page.screenshot({ path: testInfo.outputPath('navigation-analytics.png'), fullPage: true });
});
