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
  await expect(page.getByRole('heading', { level: 1 })).toContainText('下一场冒险');
  await expect(
    page.getByRole('link', { name: '市集存档 — 打开市集目录', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: '异界天赋 — 探索天赋方案', exact: true }),
  ).toBeVisible();
  const guideEntry = page.getByRole('link', { name: '开荒指南 — 进入开荒指南', exact: true });
  await expect(guideEntry).toBeVisible();
  const chapters = page.getByRole('navigation', { name: '快速进入章节' });
  await expect(chapters.getByRole('link')).toHaveCount(5);
  await expect(chapters.getByRole('link', { name: /IV\s*第四章/ })).toHaveAttribute(
    'href',
    '/poe2_act4_guide.html',
  );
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
