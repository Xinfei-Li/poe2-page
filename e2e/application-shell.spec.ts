import { test, expect } from './fixtures';
import { loginToAdmin } from './helpers/navigation';

test('direct document URLs preserve existing navigation and query/hash state', async ({ page }) => {
  await page.goto('/index.html?source=legacy#websites');
  await expect(page.getByRole('heading', { name: 'Poe2.page', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/index\.html\?source=legacy#websites$/);
});

test('public navigation loads without downloading administration code', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  await page.goto('/?source=route-check#websites');
  await expect(page.getByRole('heading', { name: 'Poe2.page', exact: true })).toBeVisible();
  expect(scripts.some((url) => /\/Home-[^/]+\.js$/.test(url))).toBe(true);
  expect(scripts.some((url) => /\/NavigationAdmin-[^/]+\.js$/.test(url))).toBe(false);
  await expect(page).toHaveURL(/\?source=route-check#websites$/);
  await loginToAdmin(page);
  expect(scripts.some((url) => /\/NavigationAdmin-[^/]+\.js$/.test(url))).toBe(true);
});

test('a failed page chunk shows a recoverable error instead of a blank page', async ({ page }) => {
  const chunk = /\/assets\/home\/Home-[^/]+\.js$/;
  await page.route(chunk, (route) => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '页面暂时无法打开', exact: true })).toBeVisible();
  await page.unroute(chunk);
  await page.getByRole('button', { name: '重新加载', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Poe2.page', exact: true })).toBeVisible();
});

test('shared dialog contains keyboard focus and restores its opener on Escape', async ({
  page,
}) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: '新增网站', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: '新增网站', exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('网站名称', { exact: true }).fill('保留未提交的内容');
  await page.mouse.click(2, 2);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('网站名称', { exact: true })).toHaveValue('保留未提交的内容');
  for (let step = 0; step < 24; step++) {
    await page.keyboard.press(step % 2 ? 'Shift+Tab' : 'Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});
