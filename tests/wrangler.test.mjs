import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('wrangler.json binds only poe2.page without test routes, workers.dev, preview or contact email/ratelimit bindings', () => {
  const raw = readFileSync(new URL('../wrangler.json', import.meta.url), 'utf8');
  const config = JSON.parse(raw);
  assert.equal(config.name, 'poe2-page');
  assert.equal(config.main, './src/server/worker.ts');
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.equal(config.env?.preview, undefined);
  // Keep the complete route allowlist explicit so unrelated domains cannot be bound here.
  assert.deepEqual(config.routes, [{ pattern: 'poe2.page', custom_domain: true }]);
  assert.doesNotMatch(JSON.stringify(config.routes), /example\.com/i);
  assert.equal(config.assets?.directory, './dist');
  assert.equal(config.assets?.binding, 'ASSETS');
  assert.equal(config.assets?.run_worker_first, true);
  assert.equal(config.observability?.enabled, true);
  assert.equal(config.ratelimits, undefined);
  assert.equal(config.send_email, undefined);
  assert.equal(config.vars?.CMS_ALLOWED_ORIGIN, 'https://poe2.page');
  assert.equal(config.vars?.CMS_GITHUB_REPO, 'Xinfei-Li/poe2-page');
  assert.equal(config.vars?.CMS_GITHUB_SCOPE, 'public_repo');
  assert.equal(config.vars?.CONTACT_ALLOWED_ORIGIN, undefined);
  assert.equal(config.vars?.EXTRA_ALLOWED_HOSTS, undefined);
  assert.doesNotMatch(raw, /poe2-page\.trade|test\.poe2\.page/);
  // Production D1 database stays untouched in Cloudflare; poe2-page Worker no longer binds it.
  assert.equal(config.d1_databases, undefined);

  // Astro config disables unused sessions so @astrojs/cloudflare does not provision a SESSION KV namespace.
  const astroConfig = readFileSync(new URL('../astro.config.mjs', import.meta.url), 'utf8');
  assert.match(astroConfig, /session:\s*false/);
});
