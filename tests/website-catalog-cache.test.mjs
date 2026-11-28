import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_CACHE_KEY,
  CATALOG_CACHE_MAX_AGE,
  isCatalogCacheRecent,
  readWebsiteCatalogCache,
  writeWebsiteCatalogCache,
} from '../apps/home/src/features/directory/lib/website-catalog-cache.ts';

const now = 1_800_000_000_000;
const site = {
  id: 'cached-public-site',
  title: '公共网站',
  url: 'https://example.com/tool',
  description: '缓存验收',
  language: 'zh-Hans',
  category: '工具',
  mark: '公',
  section: 'websites',
  position: 1,
  hidden: false,
};
const snapshot = (overrides = {}) => ({ version: 1, cachedAt: now, sites: [site], ...overrides });
function storage(raw) {
  const items = new Map([['poe2.page.navigation.v1', 'private archive']]);
  if (raw !== undefined) items.set(CATALOG_CACHE_KEY, raw);
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
}

test('a valid old catalog cache drops unlisted tool IDs without changing personal archives', () => {
  const tools = ['tool-trade', 'tool-atlas', 'tool-leveling'].map((id) => ({
    ...site,
    id,
    hidden: false,
  }));
  const saved = storage(JSON.stringify(snapshot({ sites: [site, ...tools] })));
  assert.deepEqual(readWebsiteCatalogCache(saved, now).sites, [site]);
  assert.equal(saved.items.get('poe2.page.navigation.v1'), 'private archive');
  assert.equal(writeWebsiteCatalogCache(saved, [site, ...tools], now), true);
  assert.deepEqual(JSON.parse(saved.getItem(CATALOG_CACHE_KEY)).sites, [site]);
});

test('catalog cache expires at 24 hours and rejects future or invalid timestamps', () => {
  assert.equal(isCatalogCacheRecent(now, now), true);
  assert.equal(isCatalogCacheRecent(now - CATALOG_CACHE_MAX_AGE + 1, now), true);
  for (const timestamp of [now - CATALOG_CACHE_MAX_AGE, now + 1, 0, -1, NaN, '1', null, 1.5])
    assert.equal(isCatalogCacheRecent(timestamp, now), false);
});

test('successful empty or reduced public responses fully replace cached cards', () => {
  const saved = storage(JSON.stringify(snapshot()));
  assert.equal(writeWebsiteCatalogCache(saved, [], now + 10), true);
  assert.deepEqual(
    readWebsiteCatalogCache(saved, now + 11),
    snapshot({ cachedAt: now + 10, sites: [] }),
  );
  assert.equal(
    writeWebsiteCatalogCache(saved, [{ ...site, title: '修改后的公共网站' }], now + 20),
    true,
  );
  assert.equal(readWebsiteCatalogCache(saved, now + 21).sites[0].title, '修改后的公共网站');
  assert.equal(saved.items.get('poe2.page.navigation.v1'), 'private archive');
});

test('invalid, expired and malicious catalog caches are discarded without touching private archives', () => {
  const badSnapshots = [
    '{',
    JSON.stringify(snapshot({ version: 2 })),
    JSON.stringify(snapshot({ cachedAt: now + 1 })),
    JSON.stringify(snapshot({ cachedAt: now - CATALOG_CACHE_MAX_AGE })),
    JSON.stringify(snapshot({ personal: [] })),
    JSON.stringify(snapshot({ sites: [site, site] })),
    JSON.stringify(snapshot({ sites: [{ ...site, hidden: true }] })),
    JSON.stringify(snapshot({ sites: [{ ...site, url: 'javascript:alert(1)' }] })),
    JSON.stringify(snapshot({ sites: [{ ...site, url: 'https://user:secret@example.com/' }] })),
    JSON.stringify(snapshot({ sites: [{ ...site, title: 'x'.repeat(61) }] })),
    JSON.stringify(
      snapshot({ sites: Array.from({ length: 501 }, (_, i) => ({ ...site, id: `site-${i}` })) }),
    ),
    ' '.repeat(2_000_001),
  ];
  for (const raw of badSnapshots) {
    const saved = storage(raw);
    assert.equal(readWebsiteCatalogCache(saved, now), null);
    assert.equal(saved.getItem(CATALOG_CACHE_KEY), null);
    assert.equal(saved.items.get('poe2.page.navigation.v1'), 'private archive');
  }
});

test('quota failure removes a superseded cache instead of resurrecting removed cards next time', () => {
  const saved = storage(JSON.stringify(snapshot()));
  saved.setItem = () => {
    throw new Error('Quota exceeded');
  };
  assert.equal(writeWebsiteCatalogCache(saved, [], now + 10), false);
  assert.equal(readWebsiteCatalogCache(saved, now + 20), null);
  assert.equal(saved.items.get('poe2.page.navigation.v1'), 'private archive');
});

test('unavailable storage never throws into public navigation', () => {
  const denied = () => {
    throw new Error('Storage denied');
  };
  const saved = { getItem: denied, setItem: denied, removeItem: denied };
  assert.equal(readWebsiteCatalogCache(saved, now), null);
  assert.equal(writeWebsiteCatalogCache(saved, [site], now), false);
});

test('cache writes validate the same public catalog boundary as network reads', () => {
  const saved = storage(JSON.stringify(snapshot()));
  assert.equal(writeWebsiteCatalogCache(saved, [{ ...site, hidden: true }], now), false);
  assert.equal(saved.getItem(CATALOG_CACHE_KEY), null);
  assert.equal(writeWebsiteCatalogCache(saved, [site], -1), false);
});
