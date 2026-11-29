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
  assert.equal(sections[0].id, 'favorites');
  assert.equal(sections[0].sites[0].id, 'poe2db');
  assert.ok(!sections[1].sites.some((s) => s.id === 'poe2db'));

  const chinaDb = sections[1].sites.filter((s) =>
    matchesWebsite(s, { search: '', scope: 'china', topic: 'filters' }),
  );
  assert.ok(chinaDb.some((s) => s.id === 'yile-filter'));
});
