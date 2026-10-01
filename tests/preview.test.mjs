import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../worker.ts';

test('preview uses a separate Worker and D1 without production domains', () => {
  const config = JSON.parse(readFileSync(new URL('../wrangler.json', import.meta.url), 'utf8'));
  const preview = config.env.preview;
  assert.equal(config.name, 'poe2-page');
  assert.equal(preview.name, 'poe2-page-preview');
  assert.equal(preview.vars.APP_ENV, 'preview');
  assert.deepEqual(preview.routes, [{ pattern: 'preview.poe2.page', custom_domain: true }]);
  assert(
    !preview.routes.some((route) => config.routes.some((prod) => prod.pattern === route.pattern)),
  );
  assert.equal(preview.d1_databases.length, 1);
  assert.equal(preview.d1_databases[0].binding, 'DB');
  assert.notEqual(preview.d1_databases[0].database_id, config.d1_databases[0].database_id);
  assert.notEqual(preview.d1_databases[0].database_name, config.d1_databases[0].database_name);
});

test('preview pages, redirects and errors are marked noindex without changing production', async () => {
  const env = { ASSETS: { fetch: async () => new Response('<h1>Site</h1>') } };
  for (const path of ['/', '/market/login', '/market/atlas/editor/', '/_market/index.html']) {
    const request = new Request('https://preview.example' + path);
    const preview = await worker.fetch(request, { ...env, APP_ENV: 'preview' });
    const production = await worker.fetch(request, env);
    assert.equal(preview.status, production.status);
    assert.equal(await preview.text(), await production.text());
    assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(preview.headers.get('X-Poe2-Environment'), 'preview');
    assert.equal(production.headers.get('X-Robots-Tag'), null);
  }
  const robots = await worker.fetch(new Request('https://preview.example/robots.txt'), {
    ...env,
    APP_ENV: 'preview',
  });
  assert.equal(await robots.text(), 'User-agent: *\nDisallow: /\n');
});
