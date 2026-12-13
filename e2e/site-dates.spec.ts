import { expect, test, type Page } from '@playwright/test';
import rawNav from '../src/data/catalog.ts';
import type { CatalogSite } from '../src/scripts/types.ts';
import { localData, openLocalEditor } from './helpers/cms';

test.use({ timezoneId: 'America/Denver' });
const essentials = (rawNav.sites as CatalogSite[]).filter(
  (site) => site.homeGroup === 'essential' && !site.hidden,
);
const [recent, expired, undated, future] = essentials;

test('a new CMS entry defaults addedAt to the editor local date and permits clearing it', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The CMS table workflow is verified on desktop.');
  await page.clock.setFixedTime(new Date('2026-12-15T06:30:00Z'));
  const files = await openLocalEditor(page);
  await page.getByRole('button', { name: 'Create New Entry' }).click();
  await page.setViewportSize({ width: 1520, height: 3000 });
  const date = page.getByRole('textbox', { name: '加入日期', exact: true });
  await expect(date).toHaveValue('2026-12-14');
  await date.fill('');
  await expect(date).toBeEmpty();
  expect(await localData(page, 'sites.json')).toBe(files['src/data/sites.json']);
});

async function fixtureDates(page: Page, addedAt = '2026-03-01') {
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(
      /(<script\b[^>]*id="poe2-catalog-data"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_, open, json, close) => {
        const sites = JSON.parse(json) as CatalogSite[];
        for (const site of sites) {
          delete site.addedAt;
          if (site.id === recent.id) {
            site.addedAt = addedAt;
            site.title = 'PoE2 新收录网站：装备、技能与词缀数据库';
          }
          if (site.id === expired.id) site.addedAt = '2026-02-28';
          if (site.id === future.id) site.addedAt = '2026-03-16';
        }
        return open + JSON.stringify(sites).replaceAll('<', '\\u003c') + close;
      },
    );
    await route.fulfill({ response, body: html });
  });
}

test('NEW uses the visitor date, survives rerenders and expires at local midnight', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-03-14T23:59:58-06:00') });
  await page.clock.pauseAt(new Date('2026-03-14T23:59:59-06:00'));
  await fixtureDates(page);
  await page.goto('/');
  const card = page.locator(`[data-site-id="${recent.id}"]`);
  await expect(card.locator('.site-new-badge')).toBeVisible(); // day 14
  for (const site of [expired, undated, future]) {
    await expect(page.locator(`[data-site-id="${site.id}"] .site-new-badge:visible`)).toHaveCount(
      0,
    );
  }
  await card.locator('.favorite-button').click();
  await expect(
    page.locator(`#favorites [data-site-id="${recent.id}"] .site-new-badge`),
  ).toBeVisible();
  await page.locator('[data-card-size-btn="small"]').click();
  await expect(card.locator('.site-new-badge')).toHaveText('NEW');
  await page.clock.fastForward(1500);
  await expect(card.locator('.site-new-badge')).toBeHidden(); // day 15, no build or reload
  await page.reload();
  await expect(card.locator('.site-new-badge')).toBeHidden();
});

test('NEW and the star share a row inside every card size without covering title text', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-03-14T12:00:00-06:00'));
  await fixtureDates(page, '2026-03-14');
  await page.goto('/');
  const card = page.locator(`[data-site-id="${recent.id}"]`);
  await expect(card.locator('.site-new-badge')).toBeVisible();
  for (const size of ['large', 'medium', 'small']) {
    await page.locator(`[data-card-size-btn="${size}"]`).click();
    const layout = await card.evaluate((card) => {
      const badge = card.querySelector<HTMLElement>('.site-new-badge')!;
      const star = card.querySelector<HTMLElement>('.favorite-button')!;
      const title = card.querySelector('h3')!;
      const range = document.createRange();
      range.selectNodeContents(title);
      const b = badge.getBoundingClientRect();
      const s = star.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const overlaps = [...range.getClientRects()].some(
        (r) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top,
      );
      return {
        inside: b.left >= c.left && b.right <= c.right && b.top >= c.top && b.bottom <= c.bottom,
        gap: s.left - b.right,
        centers: Math.abs(b.top + b.height / 2 - s.top - s.height / 2),
        fontSize: parseFloat(getComputedStyle(badge).fontSize),
        overlaps,
      };
    });
    expect(layout.inside, size).toBe(true);
    expect(layout.gap, size).toBeGreaterThanOrEqual(2);
    expect(layout.centers, size).toBeLessThan(1);
    expect(layout.fontSize, size).toBeGreaterThanOrEqual(8);
    expect(layout.overlaps, size).toBe(false);
    await expect(card.locator('.site-new-badge')).toHaveText('NEW');
  }
});
