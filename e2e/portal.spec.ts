import { test, expect } from './fixtures';

test.use({ javaScriptEnabled: false });

test('xinfei portal has four accessible destinations and works without JavaScript', async ({
  page,
}, testInfo) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('/xinfei/');
  await expect(page).toHaveTitle('xinfei.li');
  const links = page.getByRole('link');
  await expect(links).toHaveCount(4);
  const destinations = [
    ['PoE2.page', 'https://poe2.page/'],
    ['市集存档', 'https://poe2.page/market/'],
    ['异界天赋', 'https://poe2.page/atlas/'],
    ['开荒指南', 'https://poe2.page/poe2_leveling_guide.html'],
  ];
  for (const [name, href] of destinations) {
    const link = page.getByRole('link', { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', href);
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
  }
  expect(scripts).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('xinfei-portal.png'), fullPage: true });
});
