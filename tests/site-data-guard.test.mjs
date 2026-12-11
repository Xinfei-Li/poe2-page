import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSiteData, validateSiteData } from '../scripts/validate-navigation.mjs';
import { validateNavigationSite } from '../src/server/navigation-schema.ts';
import { validateSiteConfig } from '../src/server/site-config-schema.ts';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const dataDir = path.join(repoRoot, 'src', 'data');
const sites = JSON.parse(readFileSync(path.join(dataDir, 'sites.json'), 'utf8'));
const config = JSON.parse(readFileSync(path.join(dataDir, 'site-config.json'), 'utf8'));

/** Copy the real data files into a temp dir, then apply a CMS-style edit. */
function withData(edit) {
  const dir = mkdtempSync(path.join(tmpdir(), 'poe2-data-'));
  cpSync(dataDir, dir, { recursive: true });
  const read = (name) => JSON.parse(readFileSync(path.join(dir, name), 'utf8'));
  const write = (name, value) =>
    writeFileSync(path.join(dir, name), JSON.stringify(value, null, 2));
  edit({ read, write, dir });
  return dir;
}

async function errorsFor(edit) {
  const dir = withData(edit);
  try {
    const result = await validateSiteData(dir);
    assert.equal(result.ok, false, 'expected validation to fail');
    return result.errors.join('\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const editSite =
  (index, patch) =>
  ({ read, write }) => {
    const list = read('sites.json');
    list[index] = { ...list[index], ...patch };
    write('sites.json', list);
  };

test('the committed data files pass the build guard', async () => {
  const summary = await assertSiteData();
  assert.equal(summary.sites, sites.length);
});

test('bad site entries name the entry and field that failed', async () => {
  const id = sites[2].id;
  assert.match(
    await errorsFor(editSite(2, { url: 'javascript:alert(1)' })),
    new RegExp(`\\(${id}\\).*: url`),
  );
  assert.match(await errorsFor(editSite(2, { url: 'http://localhost/x' })), /: url/);
  assert.match(await errorsFor(editSite(2, { tier: 'best' })), /: tier/);
  assert.match(await errorsFor(editSite(2, { primaryPurpose: 'nope' })), /: primaryPurpose/);
  assert.match(await errorsFor(editSite(2, { topics: ['not-a-topic'] })), /: topics/);
  assert.match(await errorsFor(editSite(2, { serverScope: 'asia' })), /: serverScope/);
  assert.match(await errorsFor(editSite(2, { language: 'fr' })), /: language/);
  assert.match(await errorsFor(editSite(2, { title: '' })), /: title/);
  assert.match(await errorsFor(editSite(2, { checkedAt: '2026-02-30' })), /: checkedAt/);
  assert.match(await errorsFor(editSite(2, { surprise: 1 })), /unknown field surprise/);
  assert.match(
    await errorsFor(({ read, write }) => {
      const { mark: _mark, ...rest } = read('sites.json')[2];
      const list = read('sites.json');
      list[2] = rest;
      write('sites.json', list);
    }),
    /missing mark/,
  );
});

test('every invalid field of one entry is named', async () => {
  const errors = await errorsFor(editSite(2, { tier: 'best', url: 'ftp://x', checkedAt: 'soon' }));
  assert.match(errors, /failed schema validation: url, tier, checkedAt/);
  assert.doesNotMatch(errors, /failed schema validation\./);
});

test('duplicate ids and urls are rejected', async () => {
  assert.match(await errorsFor(editSite(3, { id: sites[0].id })), /Duplicate site id/);
  assert.match(await errorsFor(editSite(3, { url: sites[0].url })), /Duplicate site url/);
});

test('broken JSON and bad navigation/site-config files fail', async () => {
  assert.match(
    await errorsFor(({ dir }) => writeFileSync(path.join(dir, 'sites.json'), '[{"id": ')),
    /Invalid JSON in .*sites\.json/,
  );
  assert.match(
    await errorsFor(({ read, write }) =>
      write('navigation.json', { ...read('navigation.json'), schemaVersion: 2 }),
    ),
    /schemaVersion must be 1/,
  );
  assert.match(
    await errorsFor(({ read, write }) =>
      write('site-config.json', {
        ...read('site-config.json'),
        githubUrl: 'https://evil.example/',
      }),
    ),
    /site-config\.json: githubUrl/,
  );
});

test('site-config schema', () => {
  assert.deepEqual(validateSiteConfig(config), { ok: true });
  assert.equal(validateSiteConfig({ ...config, contactEmail: 'nope' }).ok, false);
  assert.equal(validateSiteConfig({ ...config, extra: 1 }).ok, false);
  assert.equal(validateSiteConfig({ ...config, monitoring: {} }).ok, false);
  assert.equal(validateSiteConfig({ ...config, douyinId: '' }).ok, false);
});

test('checkedAt is optional and must be a real YYYY-MM-DD date', () => {
  const base = sites[0];
  assert.equal(
    validateNavigationSite({ ...base, checkedAt: '2026-12-10' })?.checkedAt,
    '2026-12-10',
  );
  assert.ok(!('checkedAt' in validateNavigationSite({ ...base, checkedAt: '' })));
  for (const bad of ['2026-1-5', '2026-13-01', '2026-12-10T00:00', 20261210])
    assert.equal(validateNavigationSite({ ...base, checkedAt: bad }), null, String(bad));
  const yml = readFileSync(path.join(repoRoot, 'public', 'admin', 'config.yml'), 'utf8');
  assert.match(yml, /name: checkedAt\n\s+widget: string\n\s+required: false/);
});

test('npm run build validates data before anything else', () => {
  const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  assert.match(
    pkg.scripts.prebuild,
    /^node --experimental-strip-types scripts\/validate-navigation\.mjs && /,
  );
  const astroConfig = readFileSync(path.join(repoRoot, 'astro.config.mjs'), 'utf8');
  assert.match(astroConfig, /'astro:build:start'[\s\S]*assertSiteData/);
  assert.match(astroConfig, /integrations: \[siteDataGuard\]/);
});

test('validator CLI exits non-zero on bad data', () => {
  const dir = withData(editSite(1, { tier: 'best' }));
  try {
    const run = spawnSync(
      process.execPath,
      ['--experimental-strip-types', 'scripts/validate-navigation.mjs', '--data-dir', dir],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.equal(run.status, 1);
    assert.match(run.stderr, /Site data validation failed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
