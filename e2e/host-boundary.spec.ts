import { expect, test } from '@playwright/test';

test('main-site and local requests work while retired test hosts and unknown hosts return 404', async ({
  request,
}) => {
  // All requests go to the local test server; only the HTTP Host header varies.
  expect((await request.get('/')).status()).toBe(200);
  expect((await request.get('/', { headers: { Host: 'poe2.page' } })).status()).toBe(200);

  for (const host of [
    'test.poe2.page',
    'sub.test.poe2.page',
    'nested.sub.test.poe2.page',
    'poe2-page.trade',
    'sub.poe2-page.trade',
    'nested.sub.poe2-page.trade',
    'poe2-page.example.workers.dev',
    'other.poe2.page',
    'example.com',
    'poe2.page.evil.example',
    'localhost.evil.example',
  ]) {
    for (const path of ['/', '/og-image.png', '/api/cms/auth']) {
      const response = await request.get(path, { headers: { Host: host }, maxRedirects: 0 });
      expect(response.status(), `${host}${path}`).toBe(404);
      expect(await response.text(), `${host}${path}`).toBe('Not found');
    }
  }
});
