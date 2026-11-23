import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNavigationBackup,
  mergeNavigationBackup,
  navigationBackupMaxBytes,
  parseNavigationBackup,
} from '../apps/home/src/features/personal-navigation/lib/navigation-backup.ts';
import {
  emptyPreferences,
  normalizeWebsite,
  readPreferences,
} from '../apps/home/src/features/personal-navigation/lib/navigation.ts';
import { submitWebsite } from '../apps/home/src/features/personal-navigation/lib/submissions.ts';

const personal = (id, extra = {}) => ({
  id: `custom:${id}`,
  title: `个人网站 ${id}`,
  url: `https://example.com/${id}`,
  description: '本地导航备份测试',
  language: 'zh-Hans',
  category: '我的网站',
  mark: '个',
  custom: true,
  ...extra,
});
const preferences = (websites = [], favorites = [], extra = {}) => ({
  ...emptyPreferences(),
  websites,
  favorites,
  ...extra,
});
const backup = (websites = [], favorites = []) =>
  createNavigationBackup(preferences(websites, favorites), '2026-10-07T12:00:00.000Z');

test('personal classifications survive reload without invalidating older browser archives', () => {
  const legacy = personal('legacy');
  const classified = personal('classified', { serverScope: 'china', topics: ['tools', 'economy'] });
  const restored = readPreferences(JSON.stringify(preferences([legacy, classified])));
  assert.equal(restored.websites[0].serverScope, undefined);
  assert.equal(restored.websites[0].topics, undefined);
  assert.equal(restored.websites[1].serverScope, 'china');
  assert.deepEqual(restored.websites[1].topics, ['tools', 'economy']);
  assert.throws(() => normalizeWebsite({ ...legacy, serverScope: 'made-up' }));
  assert.throws(() => normalizeWebsite({ ...legacy, topics: ['made-up'] }));
  assert.throws(() => normalizeWebsite({ ...legacy, topics: 'tools' }));
});

test('personal taxonomy stays local and never changes the existing admin submission payload', async () => {
  const original = globalThis.fetch;
  let submitted;
  globalThis.fetch = async (_url, options) => {
    submitted = JSON.parse(options.body);
    return new Response('{}', { status: 200 });
  };
  try {
    const site = personal('private', { serverScope: 'china', topics: ['tools'] });
    await submitWebsite(site);
    assert.deepEqual(submitted, {
      title: site.title,
      url: site.url,
      description: site.description,
      language: site.language,
    });
  } finally {
    globalThis.fetch = original;
  }
});

test('export contains only validated personal data and favorites, never pending submissions or cached/admin fields', () => {
  const site = personal('one', {
    serverScope: 'universal',
    topics: ['tools'],
    submissionPending: true,
    hidden: true,
    adminToken: 'never-export-this',
  });
  const source = preferences([site], ['custom:one', 'poe2db'], {
    size: 'small',
    catalogCache: [{ password: 'never-export-this' }],
  });
  const exported = createNavigationBackup(source);
  assert.equal(exported.format, 'poe2.page.navigation');
  assert.equal(exported.version, 1);
  assert.equal(exported.preferences.size, 'small');
  assert.deepEqual(exported.preferences.favorites, ['custom:one', 'poe2db']);
  assert.deepEqual(exported.preferences.websites[0].topics, ['tools']);
  const raw = JSON.stringify(exported);
  for (const key of [
    'submissionPending',
    'adminToken',
    'hidden',
    'catalogCache',
    'never-export-this',
  ])
    assert.equal(raw.includes(key), false);
  assert.deepEqual(parseNavigationBackup(raw), exported);
});

test('imports reject foreign schemas, unsafe links, invalid fields, excessive counts, dangling favorites and oversized input', () => {
  const original = backup([personal('one')], ['custom:one']);
  const reject = (change) => {
    const altered = structuredClone(original);
    change(altered);
    assert.throws(() => parseNavigationBackup(JSON.stringify(altered)));
  };
  assert.throws(() => parseNavigationBackup('{'));
  assert.throws(() => parseNavigationBackup(' '.repeat(navigationBackupMaxBytes + 1)), /2 MB/);
  reject((value) => (value.version = 2));
  reject((value) => (value.format = 'poe2.page.catalog'));
  reject((value) => (value.exportedAt = '2026-02-30T00:00:00.000Z'));
  reject((value) => (value.password = 'foreign'));
  reject((value) => (value.preferences.size = ['small']));
  reject((value) => (value.preferences.favorites = ['custom:missing']));
  reject((value) => (value.preferences.favorites = ['invalid/id']));
  reject((value) => (value.preferences.favorites = Array(301).fill('poe2db')));
  reject((value) => (value.preferences.websites = Array(201).fill(value.preferences.websites[0])));
  reject((value) => value.preferences.websites.push(value.preferences.websites[0]));
  for (const url of [
    'javascript:alert(1)',
    '/admin',
    'http://127.0.0.1/',
    'https://user:pass@example.com/',
  ])
    reject((value) => (value.preferences.websites[0].url = url));
  reject((value) => (value.preferences.websites[0].topics = ['made-up']));
  reject((value) => (value.preferences.websites[0].title = { nested: true }));
  reject((value) => (value.preferences.websites[0].submissionPending = 'yes'));
});

test('merge deduplicates normalized URLs, remaps colliding IDs and all favorites, and preserves existing data and size', () => {
  const existing = personal('collision', { title: '保留原名称', submissionPending: true });
  const current = preferences([existing], ['custom:collision'], { size: 'small' });
  const incoming = backup(
    [
      personal('same-url', { url: 'https://EXAMPLE.com/collision', title: '不能覆盖原名称' }),
      personal('collision', {
        url: 'https://example.com/new',
        serverScope: 'china',
        topics: ['tools'],
      }),
      personal('repeated-new', { url: 'https://example.com/new' }),
      personal('catalog-copy', { url: 'https://example.com/public' }),
    ],
    [
      'custom:same-url',
      'custom:collision',
      'custom:repeated-new',
      'custom:catalog-copy',
      'missing-public',
    ],
  );
  incoming.preferences.websites[1].submissionPending = true;
  const catalog = [{ ...personal('public'), id: 'public-site', url: 'https://example.com/public' }];
  const currentBefore = structuredClone(current);
  const incomingBefore = structuredClone(incoming);
  const merged = mergeNavigationBackup(current, incoming, catalog, () => 'custom:fresh');
  assert.deepEqual(merged.summary, {
    addedWebsites: 1,
    mergedWebsites: 3,
    addedFavorites: 3,
    unavailableFavorites: 1,
  });
  assert.equal(merged.preferences.size, 'small');
  assert.equal(merged.preferences.websites[0].title, '保留原名称');
  assert.equal(merged.preferences.websites[0].submissionPending, true);
  assert.equal(merged.preferences.websites[1].submissionPending, false);
  assert.equal(merged.preferences.websites[1].serverScope, 'china');
  assert.deepEqual(merged.preferences.websites[1].topics, ['tools']);
  assert.deepEqual(merged.preferences.favorites, [
    'custom:collision',
    'custom:fresh',
    'public-site',
    'missing-public',
  ]);
  assert.deepEqual(current, currentBefore);
  assert.deepEqual(incoming, incomingBefore);
  assert.deepEqual(mergeNavigationBackup(merged.preferences, incoming, catalog).summary, {
    addedWebsites: 0,
    mergedWebsites: 4,
    addedFavorites: 0,
    unavailableFavorites: 0,
  });
});

test('merge rejects capacity overflow as one operation without truncating or mutating current preferences', () => {
  const current = preferences(
    Array.from({ length: 200 }, (_, index) => personal(`existing-${index}`)),
  );
  const before = structuredClone(current);
  assert.throws(() => mergeNavigationBackup(current, backup([personal('extra')]), []), /200/);
  assert.deepEqual(current, before);
  const fullFavorites = preferences(
    [],
    Array.from({ length: 300 }, (_, index) => `site-${index}`),
  );
  assert.throws(() => mergeNavigationBackup(fullFavorites, backup([], ['one-more']), []), /300/);
  assert.equal(fullFavorites.favorites.length, 300);
});
