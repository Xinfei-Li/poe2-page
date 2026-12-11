import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  emptyPreferences,
  normalizeWebsite,
  persistPreferences,
  publicWebsiteUrl,
  readPreferences,
} from '../src/scripts/preferences.ts';
import { buildDirectorySections, matchesWebsite } from '../src/scripts/filters.ts';
import rawNav from '../src/data/catalog.ts';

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

test('legacy localStorage read, persist, and reload preserve personal sites and hidden favorites', () => {
  assert.equal(STORAGE_KEY, 'poe2.page.navigation.v1');
  const legacy = {
    version: 1,
    size: 'small',
    favorites: ['poe2db', 'hidden-site', 'missing-site', 'custom:note1'],
    websites: [
      {
        id: 'custom:note1',
        title: '个人笔记',
        url: 'https://example.org/note',
        description: '测试',
        language: 'zh-Hans',
        serverScope: 'universal',
        topics: ['builds'],
        submissionPending: true,
      },
    ],
  };
  const store = new Map([[STORAGE_KEY, JSON.stringify(legacy)]]);
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  const prefs = readPreferences(storage.getItem(STORAGE_KEY));
  assert.equal(prefs.version, 1);
  assert.equal(prefs.size, 'small');
  assert.deepEqual(prefs.favorites, legacy.favorites);
  assert.deepEqual(prefs.websites, [
    { ...legacy.websites[0], category: '我的网站', mark: '个人', custom: true },
  ]);

  // An intentional edit must keep old personal data and unavailable favorite IDs.
  const edited = { ...prefs, size: 'large', favorites: [...prefs.favorites, 'new-favorite'] };
  persistPreferences(storage, edited);
  assert.deepEqual([...store.keys()], [STORAGE_KEY]);
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEY)), edited);
  const reloaded = readPreferences(storage.getItem(STORAGE_KEY));
  assert.deepEqual(reloaded, edited);

  // Use an explicit hidden catalog fixture so this never depends on live catalog contents.
  const publicSite = { ...rawNav.sites.find((site) => site.id === 'poe2db'), hidden: false };
  const catalog = [publicSite, { ...publicSite, id: 'hidden-site', hidden: true }];
  const sections = buildDirectorySections(catalog, reloaded.websites, reloaded.favorites);
  assert.deepEqual(
    sections.find((section) => section.id === 'favorites').sites.map((site) => site.id),
    ['poe2db', 'custom:note1'],
  );
  assert.ok(sections.every((section) => section.sites.every((site) => !site.hidden)));
  assert.deepEqual(reloaded.favorites, [...legacy.favorites, 'new-favorite']);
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
  const sections = buildDirectorySections(rawNav.sites, [], ['poe2db'], {
    dailyPicksLabel: rawNav.dailyPicksLabel,
  });
  const byId = Object.fromEntries(sections.map((s) => [s.id, s]));
  assert.equal(sections[0].id, 'favorites');
  assert.equal(sections[0].sites[0].id, 'poe2db');
  assert.ok(!byId.websites.sites.some((s) => s.id === 'poe2db'));
  assert.ok(!byId.essentials.sites.some((s) => s.id === 'poe2db'));
  assert.ok(!byId['daily-picks'].sites.some((s) => s.id === 'poe2db'));

  const chinaDb = byId.websites.sites.filter((s) =>
    matchesWebsite(s, { search: '', scope: 'china', topic: 'filters' }),
  );
  assert.ok(chinaDb.some((s) => s.id === 'yile-filter'));
});

test('default view renders numbered favorites, daily picks, essentials and websites without duplicates', () => {
  const sections = buildDirectorySections(rawNav.sites, [], [], {
    dailyPicksLabel: rawNav.dailyPicksLabel,
  });
  assert.deepEqual(
    sections.map((s) => [s.id, s.number, s.title]),
    [
      ['favorites', '01', '最爱的网站'],
      [
        'daily-picks',
        '02',
        `站长每日推荐(${rawNav.dailyPicksLabel?.trim() || `${rawNav.sites.filter((site) => !site.hidden && site.homeGroup === 'daily').length}/10`})`,
      ],
      ['essentials', '03', '核心必备'],
      ['websites', '04', '常用网站'],
    ],
  );
  assert.ok(
    sections[1].sites.length > 0 && sections[1].sites.every((s) => s.homeGroup === 'daily'),
  );
  assert.ok(
    sections[2].sites.length > 0 && sections[2].sites.every((s) => s.homeGroup === 'essential'),
  );
  const ids = sections.flatMap((s) => s.sites.map((site) => site.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, rawNav.sites.filter((s) => !s.hidden).length);

  // Without any homeGroup the extra sections disappear and numbering stays contiguous.
  const none = buildDirectorySections(
    rawNav.sites.map(({ homeGroup: _g, ...site }) => site),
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

  // Filtered view collapses default groups back into 常用网站 so there are no empty group boxes.
  const flat = buildDirectorySections(rawNav.sites, [], [], { groupDefault: false });
  assert.deepEqual(
    flat.map((s) => [s.id, s.number]),
    [
      ['favorites', '01'],
      ['websites', '02'],
    ],
  );
  assert.equal(flat[1].sites.length, rawNav.sites.filter((s) => !s.hidden).length);
});

test('daily title defaults to the public daily count and preserves an explicit label', () => {
  const site = rawNav.sites.find((site) => site.homeGroup === 'daily');
  const catalog = [
    { ...site, id: 'daily-one', homeGroup: 'daily', hidden: false },
    { ...site, id: 'daily-two', homeGroup: 'daily', hidden: false },
    { ...site, id: 'daily-hidden', homeGroup: 'daily', hidden: true },
  ];
  for (const dailyPicksLabel of [undefined, '', '   ']) {
    const sections = buildDirectorySections(catalog, [], ['daily-one'], { dailyPicksLabel });
    assert.equal(
      sections.find((section) => section.id === 'daily-picks').title,
      '站长每日推荐(2/10)',
    );
  }
  const sections = buildDirectorySections(catalog, [], [], { dailyPicksLabel: '  本周精选  ' });
  assert.equal(
    sections.find((section) => section.id === 'daily-picks').title,
    '站长每日推荐(本周精选)',
  );
});
