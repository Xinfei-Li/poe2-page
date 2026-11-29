import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('wrangler.json targets production domains only with preview disabled', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.json', import.meta.url), 'utf8'));
  assert.equal(config.name, 'poe2-page');
  assert.equal(config.preview_urls, false);
  assert.equal(config.env?.preview, undefined);
  assert.deepEqual(config.routes, [
    { pattern: 'poe2.page', custom_domain: true },
    { pattern: 'xinfei.li', custom_domain: true },
  ]);
  assert.equal(config.d1_databases.length, 1);
  assert.equal(config.d1_databases[0].binding, 'DB');
  assert.equal(config.d1_databases[0].database_name, 'poe2-market');
});
