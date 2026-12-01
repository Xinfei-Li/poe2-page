import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  createNavigationBackup,
  emptyPreferences,
  mergeNavigationBackup,
  normalizeWebsite,
  parseNavigationBackup,
  persistPreferences,
  publicWebsiteUrl,
  readPreferences,
} from '../src/scripts/preferences.ts';
import { buildDirectorySections, matchesWebsite } from '../src/scripts/filters.ts';
import rawNav from '../src/data/navigation.json' with { type: 'json' };

test('preferences stay 100% compatible with poe2.page.navigation.v1 localStorage contract', () => {
  const legacyRaw = JSON.stringify({
    version: 1,
    size: 'large',
    favorites: ['poe2db', 'custom:my-tool'],
    websites: [
      {
        id: 'custom:my-tool',
        title: '我的配装笔记',
        url: 'https://example.com/poe2',
        description: '个人书签',
        language: 'zh-Hans',
        serverScope: 'universal',
        topics: ['builds'],
      },
    ],
  });
  const prefs = readPreferences(legacyRaw);
  assert.equal(prefs.size, 'large');
  assert.deepEqual(prefs.favorites, ['poe2db', 'custom:my-tool']);
  assert.equal(prefs.websites.length, 1);
  assert.equal(prefs.websites[0].custom, true);
  assert.equal(prefs.websites[0].category, '我的网站');
});

test('persistPreferences backs up unreadable storage before overwriting', () => {
  const store = new Map([[STORAGE_KEY, '{corrupt json']]);
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  persistPreferences(storage, emptyPreferences());
  const keys = [...store.keys()];
  assert.ok(keys.some((k) => k.startsWith(`${STORAGE_KEY}.recovery.`)));
  assert.equal(readPreferences(store.get(STORAGE_KEY) ?? null).size, 'medium');
});

test('navigation backup export, parse, and merge preserve personal sites and favorites', () => {
  const prefs = {
    version: 1,
    size: 'small',
    favorites: ['poe2db', 'custom:note1'],
    websites: [
      {
        id: 'custom:note1',
        title: '个人笔记',
        url: 'https://example.org/note',
        description: '测试',
        language: 'zh-Hans',
        category: '我的网站',
        mark: '个人',
        custom: true,
      },
    ],
  };
  const backup = createNavigationBackup(prefs, '2026-11-30T00:00:00.000Z');
  const parsed = parseNavigationBackup(JSON.stringify(backup));
  const merged = mergeNavigationBackup(emptyPreferences(), parsed, rawNav.sites);
  assert.equal(merged.summary.addedWebsites, 1);
  assert.equal(merged.summary.addedFavorites, 2);
  assert.equal(merged.preferences.websites[0].url, 'https://example.org/note');
});

test('publicWebsiteUrl rejects private IPs, localhost, and credentials', () => {
  assert.equal(publicWebsiteUrl('https://poe2db.tw/cn/'), 'https://poe2db.tw/cn/');
  assert.equal(publicWebsiteUrl('http://127.0.0.1:8080/'), null);
  assert.equal(publicWebsiteUrl('http://localhost/admin'), null);
  assert.equal(publicWebsiteUrl('https://user:pass@example.com/'), null);
  assert.throws(() =>
    normalizeWebsite({ title: '', url: 'https://example.com', description: '', language: 'en' }),
  );
});

test('directory sections and filters separate favorites and filter by scope/topic/search', () => {
  const sections = buildDirectorySections(rawNav.sites, [], ['poe2db']);
  const byId = Object.fromEntries(sections.map((s) => [s.id, s]));
  assert.equal(sections[0].id, 'favorites');
  assert.equal(sections[0].sites[0].id, 'poe2db');
  assert.ok(!byId.websites.sites.some((s) => s.id === 'poe2db'));
  assert.ok(!byId.featured.sites.some((s) => s.id === 'poe2db'));

  const chinaDb = byId.websites.sites.filter((s) =>
    matchesWebsite(s, { search: '', scope: 'china', topic: 'filters' }),
  );
  assert.ok(chinaDb.some((s) => s.id === 'yile-filter'));
});

test('站长精选 section sits between favorites and 常用网站 without duplicating cards', () => {
  const sections = buildDirectorySections(rawNav.sites, [], []);
  assert.deepEqual(
    sections.map((s) => [s.id, s.number]),
    [
      ['favorites', '01'],
      ['featured', '02'],
      ['websites', '03'],
    ],
  );
  const featured = sections[1];
  assert.equal(featured.title, '站长精选');
  assert.ok(featured.sites.length > 0 && featured.sites.every((s) => s.featured));
  const ids = sections.flatMap((s) => s.sites.map((site) => site.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, rawNav.sites.filter((s) => !s.hidden).length);

  // Without any featured site the section disappears and numbering stays contiguous.
  const none = buildDirectorySections(
    rawNav.sites.map(({ featured: _featured, ...site }) => site),
    [],
    [],
  );
  assert.deepEqual(
    none.map((s) => [s.id, s.number]),
    [
      ['favorites', '01'],
      ['websites', '02'],
    ],
  );

  // Filtered view collapses featured back into 常用网站 so there are no empty featured boxes.
  const flat = buildDirectorySections(rawNav.sites, [], [], { groupFeatured: false });
  assert.deepEqual(
    flat.map((s) => [s.id, s.number]),
    [
      ['favorites', '01'],
      ['websites', '02'],
    ],
  );
  assert.equal(flat[1].sites.length, rawNav.sites.filter((s) => !s.hidden).length);
});
