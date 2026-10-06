import type { Browser, Page } from '@playwright/test';
import { expect } from '../fixtures';

export async function withIndependentVisitor(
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

export async function loginToAdmin(page: Page) {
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
  await expect(page.getByRole('heading', { name: '站长管理', exact: true })).toBeVisible();
}
