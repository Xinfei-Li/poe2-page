import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import { assertSiteData } from './scripts/validate-navigation.mjs';

// CMS saves commit straight to main and Cloudflare Workers Builds deploys the build output.
// Failing here fails that build, so invalid catalog data never replaces the live version.
const siteDataGuard = {
  name: 'poe2-site-data-guard',
  hooks: {
    'astro:build:start': async ({ logger }) => {
      const summary = await assertSiteData();
      logger.info(`site data valid: ${summary.sites} sites (${summary.hiddenSites} hidden)`);
    },
  },
};

export default defineConfig({
  site: 'https://poe2.page',
  output: 'static',
  build: {
    inlineStylesheets: 'always',
  },
  // App is stateless (HMAC OAuth cookie + browser localStorage); avoid provisioning unused SESSION KV.
  session: false,
  integrations: [siteDataGuard],
  adapter: cloudflare({
    imageService: 'passthrough',
    prerenderEnvironment: 'node',
  }),
});
