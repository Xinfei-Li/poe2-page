import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('homepage publishes complete sharing metadata and serves the main-site PNG', async ({
  page,
  request,
}) => {
  // Crawlers must receive metadata in the initial HTML, without running page scripts.
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'script' ? route.abort() : route.continue(),
  );
  await page.goto('/');
  const title = await page.title();
  const description = await page.locator('head meta[name="description"]').getAttribute('content');
  const image = 'https://poe2.page/og-image.png';
  const properties = {
    'og:title': title,
    'og:description': description,
    'og:image': image,
    'og:image:type': 'image/png',
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:url': 'https://poe2.page/',
    'og:type': 'website',
    'og:site_name': 'PoE2.page',
    'og:locale': 'zh_CN',
  };
  for (const [property, content] of Object.entries(properties)) {
    await expect(page.locator(`head meta[property="${property}"]`)).toHaveAttribute(
      'content',
      content!,
    );
  }
  for (const [name, content] of Object.entries({
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
  })) {
    await expect(page.locator(`head meta[name="${name}"]`)).toHaveAttribute('content', content!);
  }
  const response = await request.get('/og-image.png');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^image\/png(?:;|$)/);
  const body = await response.body();
  expect(body).toEqual(await readFile(new URL('../public/og-image.png', import.meta.url)));
  expect(body.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  expect(body.readUInt32BE(16)).toBe(1200);
  expect(body.readUInt32BE(20)).toBe(630);
  expect(body.length).toBeLessThanOrEqual(300 * 1024);

  for (const path of [
    '/market/',
    '/_market/index.html',
    '/atlas/',
    '/poe2_leveling_guide.html',
    '/poe2_crafting_codex.html',
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
