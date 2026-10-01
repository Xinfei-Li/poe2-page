import { test as base, expect } from '@playwright/test';

export const test = base.extend<{ browserChecks: void }>({
  browserChecks: [
    async ({ context, page, baseURL }, use) => {
      if (baseURL !== 'http://127.0.0.1:8795') {
        throw new Error('Browser acceptance tests must use the disposable local Worker.');
      }
      const failures: string[] = [];
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === baseURL) return route.continue();
        if (url.hostname === 'fonts.googleapis.com') {
          return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
        }
        if (url.href === 'https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js') {
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        }
        if (['www.googletagmanager.com', 'www.google-analytics.com'].includes(url.hostname)) {
          return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
        }
        failures.push(`Unexpected external request: ${url.origin}${url.pathname}`);
        await route.abort();
      });
      page.on('pageerror', (error) => failures.push(error.message));
      page.on('response', (response) => {
        if (response.status() >= 500) failures.push(`${response.status()} ${response.url()}`);
      });
      await use();
      expect(failures, 'No uncaught browser errors, server failures or external requests').toEqual(
        [],
      );
    },
    { auto: true },
  ],
});

export { expect };
