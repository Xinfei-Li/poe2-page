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
  await expect(page.locator('main > section').getByRole('heading', { level: 2 })).toHaveText([
    '最爱的网站',
    '常用网站',
    '工具目录',
  ]);
  const tools = page.getByRole('region', { name: '工具目录', exact: true });
  await expect(tools.getByRole('link', { name: '市集存档', exact: true })).toHaveAttribute(
    'href',
    '/market/',
  );
  await expect(tools.getByRole('link', { name: '异界天赋', exact: true })).toHaveAttribute(
    'href',
    '/atlas/',
  );
  await expect(tools.getByRole('link', { name: '正则工坊', exact: true })).toHaveAttribute(
    'href',
    'https://cnpoe.com/poe2/regex',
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
