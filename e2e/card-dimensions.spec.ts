import { test, expect } from '@playwright/test';

import { expectSiteNavigation } from './site-navigation';

for (const size of ['large', 'medium', 'small']) {
  test(`public cards keep their ${size} dimensions across groups and search`, async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await page.locator(`[data-card-size-btn="${size}"]`).click();
    const favorite = page.locator('#websites .favorite-button').first();
    await favorite.click();
    const cards = page.locator('.website-card');
    for (const group of ['favorites', 'essentials', 'websites']) {
      await expect(page.locator(`#${group} .website-card`).first()).toBeVisible();
    }
    const boxes = await cards.evaluateAll((items) =>
      items.map((item) => {
        const { width, height } = item.getBoundingClientRect();
        return { width, height };
      }),
    );
    const first = boxes[0];
    for (const box of boxes) {
      expect(Math.abs(first.width - box.width)).toBeLessThan(1);
      expect(Math.abs(first.height - box.height)).toBeLessThan(1);
    }

    // Fixed-height cards never show half a line: overflowing optional rows are hidden whole.
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: isMobile ? 390 : 1024, height: 800 });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const cut = await cards.evaluateAll((items) =>
      items.flatMap((card) => {
        const link = card.querySelector<HTMLElement>('.website-link')!;
        const box = link.getBoundingClientRect();
        const limit = box.bottom - parseFloat(getComputedStyle(link).paddingBottom) + 0.5;
        const rows = card.querySelectorAll<HTMLElement>(
          'h3, .website-description, .website-author, .website-domain, .website-taxonomy > span, .website-features li',
        );
        const clipped = [...rows].some((row) => {
          const rect = row.getBoundingClientRect();
          return rect.height > 0 && rect.bottom > limit;
        });
        return clipped || link.scrollHeight > link.clientHeight + 1
          ? [(card as HTMLElement).dataset.siteId]
          : [];
      }),
    );
    expect(cut).toEqual([]);
    await page.setViewportSize(viewport);

    const card = page.locator('#websites .website-card:has(.status-badge)').first();
    const tier = card.locator('.site-tier');
    await tier.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    if (isMobile) {
      const url = (await card.locator('.website-link').getAttribute('href'))!;
      await expectSiteNavigation(page, url, () => tier.tap());
    } else await tier.hover();
    const hint = tier.getByRole('tooltip');
    await expect(hint).toBeVisible();
    expect(
      await hint.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return [box.left + 2, box.right - 2].every((x) =>
          [box.top + 2, box.bottom - 2].every((y) => el.contains(document.elementFromPoint(x, y))),
        );
      }),
    ).toBe(true);
    await page.locator('#site-search-input').focus();
    const badge = card.locator('.status-badge').first();
    await badge.scrollIntoViewIfNeeded();
    await badge.click({ trial: true });

    const title = (await card.locator('h3').innerText()).trim();
    await page.locator('#site-search-input').fill(title);
    await expect(cards).toHaveCount(1);
    const single = await cards.boundingBox();
    expect(Math.abs(first.width - single!.width)).toBeLessThan(1);
    expect(single!.height).toBe(first.height);
    const link = cards.locator('.website-link');
    const url = await link.getAttribute('href');
    await expectSiteNavigation(page, url!, () => link.click());
    expect(page.context().pages()).toHaveLength(1);
    await page.locator('#site-search-input').fill('');
    await page.locator('#favorites .favorite-button').click();
    await expect(page.locator('#favorites .website-card')).toHaveCount(0);
  });
}
