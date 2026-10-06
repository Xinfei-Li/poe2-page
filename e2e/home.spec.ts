import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) -
          document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
}

test('home and guide entries remain usable without horizontal overflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Poe2.page');
  const directoryPanel = page.locator('main > .directory-panel');
  await expect(directoryPanel).toHaveCount(1);
  await expect(directoryPanel.locator(':scope > section')).toHaveCount(3);
  await expect(
    directoryPanel.locator(':scope > section').getByRole('heading', { level: 2 }),
  ).toHaveText(['最爱的网站', '常用网站', '工具目录']);
  await expect(page.locator('main > .directory-heading')).toHaveCount(1);
  await expect(
    directoryPanel.locator(
      '.directory-heading, .navigation-notice, .pending-submissions, .navigation-footer',
    ),
  ).toHaveCount(0);
  await expect(page.locator('.navigation-footer')).toContainText('非官方玩家导航');
  await expect(page.locator('.navigation-footer')).not.toContainText(/domistae|MIT/);
  await expect(
    page.locator('a[href^="/market/navigation-admin"], a[href="/admin"], a[href^="/market/login"]'),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: '站长后台', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '显示设置', exact: true })).toHaveCount(0);
  expect(
    await page.locator('body').evaluate((body) => getComputedStyle(body).backgroundImage),
  ).toContain('/home/world.webp');
  for (const surface of [
    page.getByRole('banner'),
    directoryPanel,
    page.locator('.website-card').first(),
  ]) {
    const appearance = await surface.evaluate((element) => {
      const style = getComputedStyle(element);
      const alpha = style.backgroundColor.match(/rgba\([^)]*,\s*([\d.]+)\)/)?.[1];
      return { blur: style.backdropFilter, alpha: alpha === undefined ? 1 : Number(alpha) };
    });
    expect(appearance.blur).toMatch(/blur\((?!0(?:px)?\))[^)]+\)/);
    expect(appearance.alpha).toBeLessThan(1);
  }
  await expect(page.locator('.language-badge').first()).toHaveCSS('font-size', '13px');
  await expect(page.locator('.language-badge').first()).toHaveCSS('font-weight', '400');
  const tools = page.getByRole('region', { name: '工具目录', exact: true });
  await expect(tools.getByRole('link', { name: '市集存档', exact: true })).toHaveAttribute(
    'href',
    '/market/',
  );
  await expect(tools.getByRole('link', { name: '异界天赋', exact: true })).toHaveAttribute(
    'href',
    '/atlas/',
  );
  await expect(tools.getByRole('link', { name: '正则工坊', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '流放工坊', exact: true })).toHaveAttribute(
    'href',
    'https://cnpoe.com/poe2',
  );
  const guideEntry = tools.getByRole('link', { name: '开荒指南', exact: true });
  await expect(guideEntry).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await guideEntry.click();
  await expect(page).toHaveURL(/\/poe2_leveling_guide\.html$/);
  await expect(
    page.getByRole('heading', { name: 'POE 2 Leveling Guide', exact: true }),
  ).toBeVisible();
  await expect(page.locator('a.act-link')).toHaveCount(5);
  await expectNoHorizontalOverflow(page);
  await page.getByRole('link', { name: /^Act IV — Karui Archipelago/ }).click();
  await expect(page).toHaveURL(/\/poe2_act4_guide\.html$/);
  await expect(page.getByRole('heading', { name: 'Act IV — Wraeclast Awakens' })).toBeVisible();
  await expect(page.locator('#progressTextComplete')).toHaveText('0 / 69');
  await expect(page.getByRole('button', { name: 'Import Progress', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export Progress', exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
