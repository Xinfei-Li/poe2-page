import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import rawNav from '../src/data/catalog.ts';
import rawConfig from '../src/data/site-config.json' with { type: 'json' };

test('src/data/navigation.json matches schemaVersion 1 and preserves all legacy site IDs', () => {
  assert.equal(rawNav.schemaVersion, 1);
  assert.ok(Array.isArray(rawNav.categories) && rawNav.categories.length > 0);
  assert.ok(Array.isArray(rawNav.sites) && rawNav.sites.length >= 30);

  const ids = new Set(rawNav.sites.map((s) => s.id));
  assert.equal(ids.size, rawNav.sites.length, 'site IDs must be unique');
  for (const requiredId of [
    'lakemem0ry-poe2-tools',
    'bahamut-poe2',
    'poe2db',
    'poe2-trade',
    'poe2lens',
    'cnpoe',
  ]) {
    assert.ok(ids.has(requiredId), `must preserve site ID: ${requiredId}`);
  }
  for (const forbidden of ['tool-trade', 'tool-atlas', 'tool-leveling']) {
    assert.ok(!ids.has(forbidden), `separated tool must not appear in public sites: ${forbidden}`);
  }
});

test('site-config.json exposes static contact channels (Email, Bilibili, Douyin, GitHub) without Turnstile', () => {
  assert.match(rawConfig.contactEmail, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  for (const field of ['bilibiliLabel', 'douyinLabel', 'douyinId'])
    assert.ok(rawConfig[field].trim());
  for (const [value, host] of [
    [rawConfig.bilibiliUrl, 'space.bilibili.com'],
    [rawConfig.douyinUrl, 'www.douyin.com'],
    [rawConfig.githubUrl, 'github.com'],
    ...Object.values(rawConfig.monitoring).map((value) => [value, 'dash.cloudflare.com']),
  ])
    assert.equal(new URL(value).origin, `https://${host}`);
  assert.equal('turnstileSiteKey' in rawConfig, false);
});

test('Sveltia CMS admin files match PoE2 统筹 OAuth and monitoring contract', () => {
  const yml = readFileSync(new URL('../public/admin/config.yml', import.meta.url), 'utf8');
  assert.match(yml, /name:\s*github/);
  assert.match(yml, /repo:\s*Xinfei-Li\/poe2-page/);
  assert.match(yml, /branch:\s*main/);
  assert.match(yml, /base_url:\s*https:\/\/poe2\.page/);
  assert.match(yml, /auth_endpoint:\s*\/api\/cms\/auth/);
  assert.match(yml, /auth_methods:\s*\[oauth\]/);
  assert.match(yml, /file:\s*src\/data\/navigation\.json/);

  const html = readFileSync(new URL('../src/pages/admin.astro', import.meta.url), 'utf8');
  assert.match(html, /noindex,\s*nofollow/);
  assert.match(html, /src="\/admin\/editor.html"/);
  assert.match(html, /siteConfig.monitoring.webAnalyticsUrl/);
  assert.match(html, /siteConfig.monitoring.workerObservabilityUrl/);
});

test('homeGroup, tier, bilingual languages, needsProxy, requiresDownload, and hasPaidFeatures are accepted by schema and config.yml', async () => {
  const { validateNavigationDocument, validateNavigationSite } =
    await import('../src/server/navigation-schema.ts');
  const base = rawNav.sites[0];
  const {
    homeGroup: _g,
    needsProxy: _n,
    requiresDownload: _d,
    hasPaidFeatures: _p,
    ...plain
  } = base;

  const flagged = validateNavigationSite({
    ...plain,
    language: 'zh-Hans-en',
    homeGroup: 'essential',
    tier: 'backup',
    needsProxy: true,
    requiresDownload: true,
    hasPaidFeatures: true,
  });
  assert.equal(flagged?.language, 'zh-Hans-en');
  assert.equal(flagged?.homeGroup, 'essential');
  assert.equal(flagged?.tier, 'backup');
  assert.equal(flagged?.needsProxy, true);
  assert.equal(flagged?.requiresDownload, true);
  assert.equal(flagged?.hasPaidFeatures, true);

  // The retired daily-picks group and its label are no longer accepted.
  assert.equal(validateNavigationSite({ ...plain, homeGroup: 'daily' }), null);
  for (const tier of ['editor', 'first', 'good', 'backup']) {
    assert.equal(validateNavigationSite({ ...plain, tier })?.tier, tier, tier);
  }
  assert.ok(!('tier' in validateNavigationSite({ ...plain, tier: '' })));
  for (const tier of ['daily', 'best', 1, true]) {
    assert.equal(validateNavigationSite({ ...plain, tier }), null, String(tier));
  }

  for (const lang of ['zh-Hans-Hant', 'zh-Hant-en', 'zh-Hans-en', 'all']) {
    const valid = validateNavigationSite({ ...plain, language: lang });
    assert.equal(valid?.language, lang, lang);
  }

  const essential = validateNavigationSite({ ...plain, homeGroup: 'essential' });
  assert.equal(essential?.homeGroup, 'essential');

  const off = validateNavigationSite({
    ...plain,
    homeGroup: '',
    needsProxy: false,
    requiresDownload: false,
    hasPaidFeatures: false,
  });
  assert.ok(off);
  assert.ok(
    !('homeGroup' in off) &&
      !('needsProxy' in off) &&
      !('requiresDownload' in off) &&
      !('hasPaidFeatures' in off),
  );

  assert.equal(validateNavigationSite({ ...plain, homeGroup: 'invalid-group' }), null);
  assert.equal(validateNavigationSite({ ...plain, needsProxy: 1 }), null);
  assert.equal(validateNavigationSite({ ...plain, requiresDownload: 'yes' }), null);
  assert.equal(validateNavigationSite({ ...plain, hasPaidFeatures: 1 }), null);

  const docResult = validateNavigationDocument(rawNav);
  assert.equal(docResult.ok, true);
  assert.ok(!('dailyPicksLabel' in docResult.data));
  const withLabel = validateNavigationDocument({ ...rawNav, dailyPicksLabel: '9/10' });
  assert.equal(withLabel.ok, false);
  assert.match(withLabel.errors.join(' '), /Unexpected top-level keys: dailyPicksLabel/);

  const yml = readFileSync(new URL('../public/admin/config.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(yml, /dailyPicksLabel|value:\s*daily\b/);
  assert.match(yml, /name:\s*homeGroup/);
  assert.match(yml, /name:\s*needsProxy/);
  assert.match(yml, /name:\s*requiresDownload/);
  assert.match(yml, /name:\s*hasPaidFeatures/);
  assert.match(yml, /value:\s*zh-Hans-Hant/);
  assert.match(yml, /value:\s*zh-Hant-en/);
  assert.match(yml, /value:\s*zh-Hans-en/);
});
