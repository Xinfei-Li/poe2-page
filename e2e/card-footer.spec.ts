import { expect, test } from '@playwright/test';
import { expectSiteNavigation } from './site-navigation';

for (const hydrated of [true, false]) {
  test.describe(hydrated ? 'hydrated cards' : 'static cards', () => {
    test.use({ javaScriptEnabled: hydrated });

    test('footer score, badges and empty space navigate while favorites stay independent', async ({
      page,
      isMobile,
    }) => {
      await page.goto('/');
      if (hydrated) await expect(page.locator('#favorites')).toBeAttached();
      const id = await page
        .locator('.website-card:has(.rating-row):has(.status-badge)')
        .first()
        .getAttribute('data-site-id');
      const card = page.locator(`.website-card[data-site-id="${id}"]`);
      const body = card.locator('.website-link');
      const footer = card.locator('.card-footer');
      const rating = card.locator('.site-rating');
      const url = (await body.getAttribute('href'))!;

      await expect(footer).toHaveAttribute('href', url);
      await expect(footer).toHaveAttribute('target', '_blank');
      await expect(footer).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(card.locator('a')).toHaveCount(2);
      await expect(footer.locator('a, button, input, select, textarea, [tabindex]')).toHaveCount(0);

      for (const size of hydrated ? ['small', 'medium', 'large'] : ['medium']) {
        if (hydrated) await page.locator(`[data-card-size-btn="${size}"]`).click();
        await expectSiteNavigation(page, url, () => rating.locator('svg').click());
        await expectSiteNavigation(page, url, async () => {
          // Hit the numeric text itself, separately from the face icon.
          const point = await rating.evaluate((element) => {
            const text = Array.from(element.childNodes).find(
              (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
            )!;
            const range = document.createRange();
            range.selectNodeContents(text);
            const rect = range.getBoundingClientRect();
            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
          });
          await page.mouse.click(point.x, point.y);
        });
        await expectSiteNavigation(page, url, () => card.locator('.language-badge').click());
        await expectSiteNavigation(page, url, () => card.locator('.status-badge').first().click());
        await expectSiteNavigation(page, url, async () => {
          const point = await footer.evaluate((element) => {
            const rating = element.querySelector('.site-rating')!.getBoundingClientRect();
            const badges = element.querySelector('.card-badges')!.getBoundingClientRect();
            return { x: (rating.right + badges.left) / 2, y: rating.y + rating.height / 2 };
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
      await expect(rating.locator('.rating-hint')).toBeVisible();
      await expect(rating.locator('.rating-row')).toHaveCount(3);
      await expectSiteNavigation(page, url, () => page.keyboard.press('Enter'));
      await page.keyboard.press('Tab');
      await expect(card.locator('.favorite-button')).toBeFocused();
      if (!isMobile) {
        await rating.hover();
        await expect(rating.locator('.rating-hint')).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(rating.locator('.rating-hint')).toBeHidden();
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
