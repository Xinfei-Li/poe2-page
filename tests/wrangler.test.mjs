import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('wrangler.json binds poe2.page only (never xinfei.li or preview) with Astro custom worker, observability, rate limits, and email binding', () => {
  const raw = readFileSync(new URL('../wrangler.json', import.meta.url), 'utf8');
  const config = JSON.parse(raw);
  assert.equal(config.name, 'poe2-page');
  assert.equal(config.main, './src/server/worker.ts');
  assert.equal(config.preview_urls, false);
  assert.equal(config.env?.preview, undefined);
  // xinfei.li is owned by standalone Worker xinfei-portal and must never be bound back here.
  assert.deepEqual(config.routes, [
    { pattern: 'poe2.page', custom_domain: true },
    { pattern: '*/*', zone_name: 'poe2-page.trade' },
  ]);
  assert.doesNotMatch(JSON.stringify(config.routes), /xinfei\.li/i);
  assert.equal(config.assets?.directory, './dist');
  assert.equal(config.assets?.binding, 'ASSETS');
  assert.equal(config.assets?.run_worker_first, true);
  assert.equal(config.observability?.enabled, true);
  assert.equal(config.ratelimits?.[0]?.name, 'CONTACT_RATE_LIMITER');
  assert.equal(config.send_email?.[0]?.name, 'CONTACT_EMAIL');
  assert.equal(config.vars?.CMS_ALLOWED_ORIGIN, 'https://poe2.page');
  assert.equal(config.vars?.CMS_GITHUB_REPO, 'Xinfei-Li/poe2-page');
  assert.equal(config.vars?.CMS_GITHUB_SCOPE, 'public_repo');
  assert.equal(config.vars?.CONTACT_ALLOWED_ORIGIN, 'https://poe2.page');
  assert.equal(config.vars?.EXTRA_ALLOWED_HOSTS, 'test.poe2.page');
  // Production D1 database stays untouched in Cloudflare; poe2-page Worker no longer binds it.
  assert.equal(config.d1_databases, undefined);

  // Astro config disables unused sessions so @astrojs/cloudflare does not provision a SESSION KV namespace.
  const astroConfig = readFileSync(new URL('../astro.config.mjs', import.meta.url), 'utf8');
  assert.match(astroConfig, /session:\s*false/);
});
