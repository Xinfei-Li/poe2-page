import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://poe2.page',
  output: 'static',
  build: {
    inlineStylesheets: 'always',
  },
  // App is stateless (HMAC OAuth cookie + browser localStorage); avoid provisioning unused SESSION KV.
  session: false,
  adapter: cloudflare({
    imageService: 'passthrough',
    prerenderEnvironment: 'node',
  }),
});
