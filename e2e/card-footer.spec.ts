import { expect, test } from '@playwright/test';
import { expectSiteNavigation } from './site-navigation';

for (const hydrated of [true, false]) {
  test.describe(hydrated ? 'hydrated cards' : 'static cards', () => {
    test.use({ javaScriptEnabled: hydrated });

    test('footer tier, badges and empty space navigate while favorites stay independent', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/');
      if (hydrated) await expect(page.locator('#favorites')).toBeAttached();
      const id = await page
        .locator('.website-card:has(.tier-hint-note):has(.status-badge)')
        .first()
        .getAttribute('data-site-id');
      const card = page.locator(`.website-card[data-site-id="${id}"]`);
      const body = card.locator('.website-link');
      const footer = card.locator('.card-footer');
      const tier = card.locator('.site-tier');
      const url = (await body.getAttribute('href'))!;

      await expect(footer).toHaveAttribute('href', url);
      await expect(footer).toHaveAttribute('target', '_blank');
      await expect(footer).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(card.locator('a')).toHaveCount(2);
      await expect(footer.locator('a, button, input, select, textarea, [tabindex]')).toHaveCount(0);

      for (const size of hydrated ? ['small', 'medium', 'large'] : ['medium']) {
        if (hydrated) await page.locator(`[data-card-size-btn="${size}"]`).click();
        await expectSiteNavigation(page, url, () => tier.locator('svg').click());
        // Hit the tier name itself, separately from the face icon (phones show only the
        // face on small cards).
        if (await tier.locator('.tier-label').isVisible())
          await expectSiteNavigation(page, url, () => tier.locator('.tier-label').click());
        await expectSiteNavigation(page, url, () => card.locator('.language-badge').click());
        await expectSiteNavigation(page, url, () => card.locator('.status-badge').first().click());
        await expectSiteNavigation(page, url, async () => {
          const point = await footer.evaluate((element) => {
            const tier = element.querySelector('.site-tier')!.getBoundingClientRect();
            const badges = element.querySelector('.card-badges')!.getBoundingClientRect();
            return { x: (tier.right + badges.left) / 2, y: tier.y + tier.height / 2 };
          });
          await page.mouse.click(point.x, point.y);
        });
        const bounds = (await footer.boundingBox())!;
        await expectSiteNavigation(page, url, () =>
          footer.click({ position: { x: 2, y: bounds.height - 2 } }),
        );
      }

      await body.focus();
      await page.keyboard.press('Tab');
      await expect(footer).toBeFocused();
      const hint = tier.locator('.tier-hint');
      await expect(hint).toBeVisible();
      await expect(hint.locator('.tier-hint-title')).toHaveText(
        (await tier.getAttribute('aria-label'))!,
      );
      await expect(hint.locator('.tier-hint-note')).not.toBeEmpty();
      // Language, 免费/部分付费 and 网页/需下载 are always present; 需梯子 only when flagged.
      expect(await hint.locator('.tier-hint-tags > span').count()).toBeGreaterThanOrEqual(3);
      await expectSiteNavigation(page, url, () => page.keyboard.press('Enter'));
      await page.keyboard.press('Tab');
      await expect(card.locator('.favorite-button')).toBeFocused();
      if (!isMobile) {
        await tier.hover();
        await expect(hint).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(hint).toBeHidden();
      }

      if (hydrated) {
        await card.locator('.favorite-button').click();
        await expect(card.locator('.favorite-button')).toHaveAttribute('aria-pressed', 'true');
        await expect(page).toHaveURL('/');
        expect(page.context().pages()).toHaveLength(1);
      }
    });
  });
}
