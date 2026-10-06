import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { loginToAdmin, withIndependentVisitor } from './helpers/navigation';

const endpoint = '/market/api/guestbook';
const management = `${endpoint}/admin`;

function publicMessages(page: Page) {
  return page.getByRole('region', { name: '公开留言', exact: true });
}

async function openManagement(page: Page) {
  await page.getByRole('tab', { name: '留言管理', exact: true }).click();
  const panel = page.getByRole('tabpanel', { name: '留言管理', exact: true });
  await expect(panel.getByRole('heading', { name: '留言管理', exact: true })).toBeVisible();
  await expect(panel.getByRole('region', { name: '留言管理列表', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  return panel;
}

async function refreshPublic(page: Page) {
  const response = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint && response.request().method() === 'GET',
  );
  await page
    .getByRole('region', { name: '留言板', exact: true })
    .getByRole('button', { name: '刷新留言', exact: true })
    .click();
  expect((await response).status()).toBe(200);
  await expect(publicMessages(page)).toHaveAttribute('aria-busy', 'false');
}

test('guestbook moderation is private until approval, escapes text, and keeps root admin sessions across refresh', async ({
  page,
  context,
  browser,
  baseURL,
}, testInfo) => {
  const suffix = randomUUID().slice(0, 8);
  const name = `E2E ${testInfo.project.name} ${suffix}`;
  const content = `验收留言 ${suffix}\n<img src="/guestbook-probe" onerror="document.documentElement.dataset.guestbookExecuted='yes'">`;
  const reply = `站长回复 ${suffix} <b>按文字显示</b>`;
  await page.goto('/');
  const form = page.getByRole('form', { name: '发表留言', exact: true });
  await form.getByLabel('称呼（选填）', { exact: true }).fill(name);
  await form.getByLabel('留言内容', { exact: true }).fill(content);
  const submitted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint && response.request().method() === 'POST',
  );
  await form.getByRole('button', { name: '提交留言', exact: true }).click();
  const response = await submitted;
  expect(response.status()).toBe(202);
  expect(await response.json()).toEqual({ accepted: true });
  await expect(form.getByRole('status')).toHaveText('留言已提交，待站长审核后公开。');
  await expect(form.getByLabel('留言内容', { exact: true })).toHaveValue('');
  await refreshPublic(page);
  await expect(
    publicMessages(page).getByRole('article', { name: `${name}的留言`, exact: true }),
  ).toHaveCount(0);

  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    await expect(publicMessages(visitor)).toHaveAttribute('aria-busy', 'false');
    const visible = publicMessages(visitor).getByRole('article', {
      name: `${name}的留言`,
      exact: true,
    });
    await expect(visible).toHaveCount(0);
    expect(
      (await visitor.context().cookies()).some((cookie) => cookie.name === 'market_session'),
    ).toBe(false);

    await loginToAdmin(page);
    const sessions = (await context.cookies()).filter((cookie) => cookie.name === 'market_session');
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
    });
    await page.reload();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: '站长管理', exact: true })).toBeVisible();
    const panel = await openManagement(page);
    const filters = panel.getByRole('combobox', { name: '筛选留言状态', exact: true });
    await expect(filters).toHaveValue('pending');
    const record = panel.getByRole('article', { name, exact: true });
    await expect(record).toContainText(content);
    await expect(record).toContainText('待审核');
    await expect(record.locator('img, script')).toHaveCount(0);
    const id = await record.getAttribute('data-message-id');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const anonymous = await visitor.evaluate(
      async ({ path, id }) => {
        const results = [];
        for (const [target, method] of [
          [path, 'GET'],
          [`${path}/${id}`, 'PATCH'],
          [`${path}/${id}`, 'DELETE'],
        ]) {
          const response = await fetch(target, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: method === 'PATCH' ? JSON.stringify({ status: 'published' }) : undefined,
          });
          results.push({ status: response.status, body: await response.json() });
        }
        return results;
      },
      { path: management, id },
    );
    for (const denied of anonymous) {
      expect(denied.status).toBe(403);
      expect(Object.keys(denied.body)).toEqual(['error']);
    }

    await record.getByLabel('站长回复', { exact: true }).fill(reply);
    await record.getByRole('button', { name: '保存回复', exact: true }).click();
    await expect(panel.getByRole('status')).toHaveText('站长回复已保存。');
    await expect(record).toContainText('待审核');
    await refreshPublic(visitor);
    await expect(visible).toHaveCount(0);
    await record.getByRole('button', { name: '公开留言', exact: true }).click();
    await expect(record).toHaveCount(0);
    await filters.selectOption('published');
    await expect(filters).toHaveValue('published');
    await expect(record).toBeVisible();
    await expect(record).toContainText('已公开');
    await expect(record.getByLabel('站长回复', { exact: true })).toHaveValue(reply);

    await refreshPublic(visitor);
    await expect(visible).toBeVisible();
    await expect(visible.locator('.guestbook-text').first()).toHaveText(content);
    await expect(visible.getByRole('heading', { name: '站长回复', exact: true })).toBeVisible();
    await expect(visible.locator('.guestbook-reply .guestbook-text')).toHaveText(reply);
    await expect(visible.locator('img, script, b')).toHaveCount(0);
    expect(
      await visitor.evaluate(() => document.documentElement.dataset.guestbookExecuted),
    ).toBeUndefined();

    await record.getByRole('button', { name: '隐藏留言', exact: true }).click();
    await expect(record).toHaveCount(0);
    await filters.selectOption('hidden');
    await expect(filters).toHaveValue('hidden');
    await expect(record).toBeVisible();
    await expect(record).toContainText('已隐藏');
    await refreshPublic(visitor);
    await expect(visible).toHaveCount(0);
    await record.getByRole('button', { name: '删除留言', exact: true }).click();
    const confirmation = record.getByRole('group', { name: '确认删除留言', exact: true });
    await expect(confirmation).toContainText('留言及站长回复');
    await confirmation.getByRole('button', { name: '确认删除', exact: true }).click();
    await expect(record).toHaveCount(0);
    await filters.selectOption('all');
    await expect(filters).toHaveValue('all');
    await expect(panel.getByRole('region', { name: '留言管理列表', exact: true })).toHaveAttribute(
      'aria-busy',
      'false',
    );
    await expect(record).toHaveCount(0);

    const loggedOut = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/market/logout' &&
        response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: '退出登录', exact: true }).click();
    expect((await loggedOut).status()).toBe(303);
    await expect(page).toHaveURL(
      (url) => url.pathname === '/market/login' && url.searchParams.get('next') === '/admin',
    );
    expect((await context.cookies()).filter((cookie) => cookie.name === 'market_session')).toEqual(
      [],
    );
    await page.goto('/admin');
    await expect(page).toHaveURL(
      (url) => url.pathname === '/market/login' && url.searchParams.get('next') === '/admin',
    );
    await expect(page.getByRole('heading', { name: '站长登录', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '站长管理', exact: true })).toHaveCount(0);
  });
});

test('failed guestbook submission keeps typed content and succeeds when retried', async ({
  page,
}, testInfo) => {
  const suffix = randomUUID().slice(0, 8);
  const name = `重试 ${testInfo.project.name} ${suffix}`;
  const content = `网络失败后保留这条留言 ${suffix}`;
  await page.goto('/');
  const form = page.getByRole('form', { name: '发表留言', exact: true });
  const nameInput = form.getByLabel('称呼（选填）', { exact: true });
  const contentInput = form.getByLabel('留言内容', { exact: true });
  await nameInput.fill(name);
  await contentInput.fill(content);
  let interrupted = 0;
  await page.route(`**${endpoint}`, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    interrupted++;
    await route.abort('failed');
  });
  await form.getByRole('button', { name: '提交留言', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText('内容已保留');
  await expect(nameInput).toHaveValue(name);
  await expect(contentInput).toHaveValue(content);
  expect(interrupted).toBe(1);
  await page.unroute(`**${endpoint}`);
  const sent = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint && response.request().method() === 'POST',
  );
  await form.getByRole('button', { name: '提交留言', exact: true }).click();
  expect((await sent).status()).toBe(202);
  await expect(form.getByRole('status')).toHaveText('留言已提交，待站长审核后公开。');
  await expect(form.getByRole('alert')).toHaveCount(0);
  await expect(contentInput).toHaveValue('');
  await refreshPublic(page);
  await expect(
    publicMessages(page).getByRole('article', { name: `${name}的留言`, exact: true }),
  ).toHaveCount(0);
  await loginToAdmin(page);
  const panel = await openManagement(page);
  const record = panel.getByRole('article', { name, exact: true });
  await expect(record).toHaveCount(1);
  await expect(record).toContainText(content);
  await record.getByRole('button', { name: '删除留言', exact: true }).click();
  await record
    .getByRole('group', { name: '确认删除留言', exact: true })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(record).toHaveCount(0);
});
