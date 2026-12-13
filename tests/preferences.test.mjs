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
import { isBanRiskSite } from '../src/scripts/ban-risk.ts';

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
    // The retired 'builds' topic is read back as its successor 'build-ref'.
    {
      ...legacy.websites[0],
      topics: ['build-ref'],
      category: '我的网站',
      mark: '个人',
      custom: true,
    },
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
  const sections = buildDirectorySections(rawNav.sites, [], ['poe2db']);
  const byId = Object.fromEntries(sections.map((s) => [s.id, s]));
  assert.equal(sections[0].id, 'favorites');
  assert.equal(sections[0].sites[0].id, 'poe2db');
  assert.ok(!byId.websites.sites.some((s) => s.id === 'poe2db'));
  assert.ok(!byId.essentials.sites.some((s) => s.id === 'poe2db'));
  assert.equal(byId['daily-picks'], undefined);

  const chinaDb = byId.websites.sites.filter((s) =>
    matchesWebsite(s, { search: '', scope: 'china', topic: 'filter-editor' }),
  );
  assert.ok(chinaDb.some((s) => s.id === 'yile-filter'));
});

test('default view renders numbered favorites, essentials and websites without duplicates', () => {
  const sections = buildDirectorySections(rawNav.sites, [], []);
  assert.deepEqual(
    sections.map((s) => [s.id, s.number, s.title]),
    [
      ['favorites', '01', '最爱的网站'],
      ['essentials', '02', '核心必备'],
      ['websites', '03', '常用网站'],
    ],
  );
  // Core essentials include PoE2DB, which stays an editor pick and leads by tier order.
  assert.deepEqual(
    sections[1].sites.map((s) => [s.id, s.tier]),
    [
      ['poe2db', 'editor'],
      ['poe-ninja', 'first'],
      ['poe2-official', 'first'],
      ['poe2-trade', 'first'],
    ],
  );
  assert.ok(sections[1].sites.every((s) => s.homeGroup === 'essential'));
  // Former daily picks return to their purpose groups inside 常用网站.
  const websiteIds = sections[2].sites.map((s) => s.id);
  for (const id of ['cnpoe', 'filterblade', 'pobr', 'webpob', 'usagi-deals']) {
    assert.ok(websiteIds.includes(id), id);
  }
  const ids = sections.flatMap((s) => s.sites.map((site) => site.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, rawNav.sites.filter((s) => !s.hidden && !isBanRiskSite(s)).length);
  for (const site of rawNav.sites.filter(isBanRiskSite)) assert.ok(!ids.includes(site.id));
  const optedIn = buildDirectorySections(rawNav.sites, [], [], { showBanRisk: true });
  const optedInIds = optedIn.flatMap((s) => s.sites.map((site) => site.id));
  assert.equal(new Set(optedInIds).size, optedInIds.length);
  assert.equal(optedInIds.length, rawNav.sites.filter((s) => !s.hidden).length);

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
  assert.equal(
    flat[1].sites.length,
    rawNav.sites.filter((s) => !s.hidden && !isBanRiskSite(s)).length,
  );
});

test('an archive saved while daily picks existed still loads after their removal', () => {
  const raw = JSON.stringify({
    version: 1,
    size: 'small',
    favorites: ['webpob', 'poe2db', 'custom:old', 'retired-site'],
    websites: [
      {
        id: 'custom:old',
        title: '旧书签',
        url: 'https://example.com/old',
        description: '',
        language: 'zh-Hans',
        homeGroup: 'daily',
        tier: 'editor',
        rating: { note: '旧', fit: 5, reliability: 5, ease: 5 },
        cmsScore: 10,
      },
    ],
    dailyPicksLabel: '9/10',
  });
  const prefs = readPreferences(raw);
  assert.equal(prefs.size, 'small');
  assert.deepEqual(prefs.favorites, ['webpob', 'poe2db', 'custom:old', 'retired-site']);
  assert.deepEqual(prefs.websites, [
    {
      id: 'custom:old',
      title: '旧书签',
      url: 'https://example.com/old',
      description: '',
      language: 'zh-Hans',
      category: '我的网站',
      mark: '旧书',
      custom: true,
      submissionPending: false,
    },
  ]);
  const sections = buildDirectorySections(rawNav.sites, prefs.websites, prefs.favorites);
  assert.deepEqual(
    sections[0].sites.map((site) => site.id),
    ['webpob', 'poe2db', 'custom:old'],
  );
  assert.ok(!sections.some((section) => section.id === 'daily-picks'));
  const storage = new Map([[STORAGE_KEY, raw]]);
  persistPreferences(
    {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
    prefs,
  );
  assert.equal(storage.size, 1, 'readable archive is not moved to recovery');
  assert.deepEqual(readPreferences(storage.get(STORAGE_KEY)), prefs);
});

test('archived personal sites with retired topic ids map to current ids instead of being dropped', () => {
  const raw = JSON.stringify({
    version: 1,
    size: 'medium',
    favorites: [],
    websites: [
      {
        id: 'custom:old-topics',
        title: '旧主题',
        url: 'https://example.org/old',
        description: '',
        language: 'zh-Hans',
        topics: ['exchange', 'trends', 'hideout', 'tools', 'filters'],
      },
      {
        id: 'custom:broad-topics',
        title: '旧大类',
        url: 'https://example.org/broad',
        description: '',
        language: 'zh-Hans',
        topics: ['economy', 'documents', 'builds'],
      },
      {
        id: 'custom:unknown-topic',
        title: '未知主题',
        url: 'https://example.org/unknown',
        description: '',
        language: 'zh-Hans',
        topics: ['not-a-topic'],
      },
    ],
  });
  const prefs = readPreferences(raw);
  assert.deepEqual(
    prefs.websites.map((site) => [site.id, site.topics]),
    [
      ['custom:old-topics', ['currency', 'cosmetics', 'toolbox', 'filter-preset']],
      ['custom:broad-topics', ['currency', 'mechanics', 'build-ref']],
    ],
  );
  const reloaded = readPreferences(
    JSON.stringify({ version: 1, size: 'medium', favorites: [], websites: prefs.websites }),
  );
  assert.deepEqual(reloaded.websites, prefs.websites);
});
