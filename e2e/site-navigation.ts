import { expect, type Page } from '@playwright/test';

/** Exercise the real external link while serving its destination entirely from a fixture. */
export async function expectSiteNavigation(
  page: Page,
  url: string,
  activate: () => Promise<unknown>,
) {
  const destination = new URL(url).href;
  const context = page.context();
  const localOrigin = new URL(page.url()).origin;
  const external = (requestURL: URL) => requestURL.origin !== localOrigin;
  const handler = async (route: import('@playwright/test').Route) => {
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Local site destination</title><p>Site navigation fixture</p>',
    });
  };
  // Even an incorrect link must never send a request to an external server.
  await context.route(external, handler);
  try {
    const opened = page.waitForEvent('popup');
    await activate();
    const popup = await opened;
    try {
      await expect(popup).toHaveURL(destination);
      await expect(popup).toHaveTitle('Local site destination');
      expect(await popup.evaluate(() => window.opener)).toBeNull();
    } finally {
      await popup.close();
    }
  } finally {
    await context.unroute(external, handler);
  }
}
