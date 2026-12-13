import { expect, test, type Page } from '@playwright/test';
import rawNav from '../src/data/catalog.ts';
import { isBanRiskSite, BAN_RISK_WARNING } from '../src/scripts/ban-risk.ts';
import { isPublicCatalogSite } from '../src/scripts/filters.ts';
import { STORAGE_KEY } from '../src/scripts/preferences.ts';
import type { CatalogSite } from '../src/scripts/types.ts';

const publicSites = (rawNav.sites as CatalogSite[]).filter(isPublicCatalogSite);
const riskSites = publicSites.filter(isBanRiskSite);
const safeCount = publicSites.length - riskSites.length;
const favorite = riskSites[0];

async function toggleRisk(page: Page) {
  if (!(await page.locator('#more-filters').isVisible())) {
    await page.getByRole('button', { name: '更多', exact: true }).click();
  }
  await page.locator('.ban-risk-toggle').click();
}

test('risk sites are absent from static cards, default sections, purposes, search, totals and saved favorites', async ({
  page,
}) => {
  await page.addInitScript(
    ({ key, id }) => {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, size: 'medium', favorites: [id], websites: [] }),
      );
    },
    { key: STORAGE_KEY, id: favorite.id },
  );
  const response = await page.goto('/');
  expect(await response!.text()).not.toMatch(/<article[^>]*data-ban-risk=/);
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
  await expect(page.locator('[data-purpose-group="ban-risk"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '封号风险', exact: true })).toBeHidden();
  await expect(page.locator('#favorites .website-card')).toHaveCount(0);
  await expect(page.locator('#filter-summary')).toHaveText(`${safeCount} 项`);
  await page.getByRole('searchbox').fill(favorite.title);
  await expect(page.locator('#filter-summary')).toHaveText('0 项');
  await expect(page.locator('.website-card')).toHaveCount(0);
  await toggleRisk(page);
  await expect(page.locator('#filter-summary')).toHaveText('1 项');
  await expect(page.locator(`#favorites [data-site-id="${favorite.id}"]`)).toBeVisible();
  await page.getByRole('searchbox').fill('');
  await expect(page.locator('#filter-summary')).toHaveText(`${publicSites.length} 项`);
  await expect(page.locator('[data-purpose-group]').last()).toHaveAttribute(
    'data-purpose-group',
    'ban-risk',
  );
  await expect(page.locator('#ban-risk-notice')).toContainText(BAN_RISK_WARNING);
  await page.getByRole('button', { name: '站长推荐', exact: true }).click();
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
});

test('the choice and dismissed warning survive reloads, while turning off preserves favorites', async ({
  page,
}) => {
  await page.goto('/');
  await toggleRisk(page);
  await expect(page.getByRole('switch', { name: '显示封号风险网站' })).toBeChecked();
  await page.getByRole('button', { name: '封号风险', exact: true }).click();
  await expect(page.locator('.website-card')).toHaveCount(riskSites.length);
  await expect(page.locator('[data-subtopics="ban-risk"] [data-topic-filter]:visible')).toHaveText([
    '全部封号风险',
    '现实货币交易 2',
    '客户端修改 1',
    '多开 1',
  ]);
  await page.locator(`[data-toggle-fav="${favorite.id}"]`).click();
  await page.getByRole('button', { name: '关闭封号风险提示' }).click();
  await expect(page.locator('#ban-risk-notice')).toBeHidden();
  await page.reload();
  await expect(page.locator(`[data-site-id="${favorite.id}"]`)).toBeVisible();
  await expect(page.locator('#ban-risk-notice')).toBeHidden();
  await toggleRisk(page);
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).favorites, STORAGE_KEY),
  ).toContain(favorite.id);
  await page.reload();
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
  await toggleRisk(page);
  await expect(page.locator(`#favorites [data-site-id="${favorite.id}"]`)).toBeVisible();
  await expect(page.locator('#ban-risk-notice')).toBeHidden();
});

test('the three subtopics filter correctly and every card size keeps the risk label and link policy', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  await toggleRisk(page);
  await page.getByRole('button', { name: '封号风险', exact: true }).click();
  for (const [topic, count] of [
    ['rmt', 2],
    ['client-mod', 1],
    ['multibox', 1],
  ] as const) {
    await page.locator(`[data-topic-filter="${topic}"]`).click();
    await expect(page.locator('.website-card')).toHaveCount(count);
  }
  await page.getByRole('button', { name: '全部封号风险', exact: true }).click();
  for (const size of ['large', 'medium', 'small']) {
    await page.locator(`[data-card-size-btn="${size}"]`).click();
    const cards = page.locator('[data-ban-risk]');
    await expect(cards).toHaveCount(riskSites.length);
    for (const card of await cards.all()) {
      await expect(card).not.toHaveAttribute('data-tier');
      await expect(card.locator('.site-ban-risk')).toHaveAttribute('aria-label', '封号风险');
      for (const link of await card.locator('a').all()) {
        await expect(link).toHaveAttribute('rel', 'nofollow noopener noreferrer');
      }
      const icon = await card.locator('.ban-risk-icon').boundingBox();
      expect(icon?.width).toBe(24);
      expect(icon?.height).toBe(24);
      if (isMobile && size === 'small') await expect(card.locator('.tier-label')).toBeHidden();
      else await expect(card.locator('.tier-label')).toBeVisible();
    }
  }
});

test('no risk sites means no switch even with a previously saved opt-in', async ({ page }) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ version: 1, showBanRisk: true })),
    STORAGE_KEY,
  );
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(
      /(<script\b[^>]*id="poe2-catalog-data"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_, open, json, close) => {
        const sites = (JSON.parse(json) as CatalogSite[]).filter((site) => !isBanRiskSite(site));
        return open + JSON.stringify(sites).replaceAll('<', '\\u003c') + close;
      },
    );
    await route.fulfill({ response, body: html });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '更多', exact: true }).click();
  await expect(page.locator('#ban-risk-setting')).toBeHidden();
  await expect(page.locator('[data-group-filter="ban-risk"]')).toBeHidden();
  await expect(page.locator('#ban-risk-notice')).toBeHidden();
});

test('blocked localStorage remains usable and fails closed after reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Storage unavailable', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
  await toggleRisk(page);
  await page.getByRole('button', { name: '封号风险', exact: true }).click();
  await expect(page.locator('.website-card')).toHaveCount(riskSites.length);
  await page.getByRole('button', { name: '关闭封号风险提示' }).click();
  await expect(page.locator('#ban-risk-notice')).toBeHidden();
  await page.reload();
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('another tab disabling the option removes risk cards and an active risk filter', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await toggleRisk(page);
  await page.getByRole('button', { name: '封号风险', exact: true }).click();
  const other = await context.newPage();
  await other.goto('/');
  await toggleRisk(other);
  await expect(page.locator('[data-ban-risk]')).toHaveCount(0);
  await expect(page.locator('[data-group-filter="ban-risk"]')).toBeHidden();
  await expect(page.locator('#filter-summary')).toHaveText(`${safeCount} 项`);
  await other.close();
});
