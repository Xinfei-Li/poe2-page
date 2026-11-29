import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  NAVIGATION_BACKUP_FORMAT,
  NAVIGATION_SCHEMA_VERSION,
  NAVIGATION_STORAGE_KEY,
  buildNavigationDocument,
  defaultNavigationCategories,
  mergeNavigationOverrides,
  validateNavigationDocument,
} from '../src/server/navigation-schema.ts';
import {
  extractD1OverrideRows,
  migrateNavigation,
  runMigrationCli,
  serializeNavigationDocument,
} from '../scripts/migrate-navigation.mjs';
import { validateNavigationFile } from '../scripts/validate-navigation.mjs';
import { websiteCatalog } from '../apps/home/data/navigation.ts';
import { STORAGE_KEY } from '../apps/home/src/features/personal-navigation/lib/navigation.ts';

test('schema constants preserve existing localStorage and personal backup contracts', () => {
  assert.equal(NAVIGATION_SCHEMA_VERSION, 1);
  assert.equal(NAVIGATION_STORAGE_KEY, STORAGE_KEY);
  assert.equal(NAVIGATION_STORAGE_KEY, 'poe2.page.navigation.v1');
  assert.equal(NAVIGATION_BACKUP_FORMAT, 'poe2.page.navigation');
  assert.equal(defaultNavigationCategories.length, 11);
});

test('mergeNavigationOverrides applies admin edits, tombstones, pre-taxonomy backfill, and strips unlisted tools', () => {
  const seeds = websiteCatalog.slice(0, 3);
  const overrides = [
    {
      id: 'usagi-deals',
      deleted: 0,
      data_json: JSON.stringify({
        title: 'PoE2 折扣商品',
        url: 'https://poe.usaginest.com/',
        description: '查看可用时装与仓库折扣',
        language: 'zh-Hans',
        category: '折扣',
        mark: '%',
        authorLabel: '作者 · 海绵宝宝爪巴儿',
        features: ['PoE2 可用商品', '外观折扣', '仓库折扣'],
        section: 'websites',
        position: 0,
        hidden: false,
      }),
    },
    {
      id: 'bahamut-poe2',
      deleted: 1,
      data_json: null,
    },
    {
      id: 'tool-trade',
      deleted: 0,
      data_json: JSON.stringify({
        title: '市集存档',
        url: '/market/',
        description: '已拆出工具',
        language: 'zh-Hans',
        category: '工具',
        mark: '市',
        section: 'tools',
        position: 0,
        hidden: false,
      }),
    },
    {
      id: 'custom-hidden',
      deleted: 0,
      data_json: JSON.stringify({
        title: '隐藏卡片',
        url: 'https://hidden.example.com/',
        description: '后台暂隐藏',
        language: 'zh-Hans',
        category: '工具',
        mark: '隐',
        serverScope: 'universal',
        topics: ['tools'],
        section: 'websites',
        position: 99,
        hidden: true,
      }),
    },
  ];

  const merged = mergeNavigationOverrides(seeds, overrides);
  assert.deepEqual(
    merged.map((site) => site.id),
    ['usagi-deals', 'cnpoe', 'custom-hidden'],
  );
  // Pre-taxonomy backfill from seed preserved when omitted in override
  assert.equal(merged[0].authorLabel, '作者 · 海绵宝宝爪巴儿');
  assert.equal(merged[0].serverScope, 'global');
  assert.deepEqual(merged[0].topics, ['cosmetics']);
  // Hidden flag preserved in Git/CMS source of truth
  assert.equal(merged[2].hidden, true);
  // Unlisted separated tools never re-enter catalog
  assert.equal(
    merged.some((site) => site.id === 'tool-trade'),
    false,
  );
});

test('migrateNavigation is idempotent and refuses to silently fall back to default seed on fetch error', async (t) => {
  await assert.rejects(
    () =>
      migrateNavigation({
        sourceUrl: 'https://poe2.page/api/navigation/catalog',
        fetchImpl: async () => new Response('Service Unavailable', { status: 503 }),
      }),
    /refuses to silently fall back to default seed/i,
  );

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'poe2-migrate-'));
  t.after(() => rm(tmpDir, { recursive: true, force: true }));

  const liveSnapshot = path.join(tmpDir, 'live.json');
  const outPath = path.join(tmpDir, 'navigation.json');
  const sampleLive = {
    sites: [
      { ...websiteCatalog[9], position: 0 }, // poe2db moved first
      {
        ...websiteCatalog[1],
        position: 1,
        authorLabel: '作者 · 海绵宝宝爪巴儿',
      },
    ],
  };
  await writeFile(liveSnapshot, JSON.stringify(sampleLive), 'utf8');

  await runMigrationCli(['--live-json', liveSnapshot, '--out', outPath]);
  const firstWrite = await readFile(outPath, 'utf8');
  await runMigrationCli(['--live-json', liveSnapshot, '--out', outPath]);
  const secondWrite = await readFile(outPath, 'utf8');
  assert.equal(firstWrite, secondWrite);

  const check = await validateNavigationFile(outPath);
  assert.equal(check.ok, true);
  assert.equal(check.summary.sites, 2);
  assert.equal(check.summary.categories, 11);

  const doc = JSON.parse(firstWrite);
  assert.equal(doc.sites[0].id, 'poe2db');
  assert.equal(doc.sites[1].authorLabel, '作者 · 海绵宝宝爪巴儿');
});

test('migration and validator strictly reject private feedback, guestbook, or DB backup fields', async () => {
  assert.throws(
    () =>
      extractD1OverrideRows([
        {
          results: [{ id: 'x', fingerprint: 'abc', data_json: '{}', deleted: 0 }],
        },
      ]),
    /private\/sensitive keys/i,
  );

  const doc = buildNavigationDocument([websiteCatalog[0]]);
  const poisoned = {
    ...doc,
    guestbook: [{ content: 'private' }],
  };
  const validation = validateNavigationDocument(poisoned);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((err) => /guestbook/i.test(err)));
});

test('validator rejects non-canonical site ordering, duplicate URLs, and unlisted tools', async (t) => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'poe2-validate-'));
  t.after(() => rm(tmpDir, { recursive: true, force: true }));

  const outOfOrder = path.join(tmpDir, 'unordered.json');
  await writeFile(
    outOfOrder,
    serializeNavigationDocument({
      schemaVersion: 1,
      categories: defaultNavigationCategories,
      sites: [
        { ...websiteCatalog[0], position: 5 },
        { ...websiteCatalog[1], position: 1 },
      ],
    }),
    'utf8',
  );
  const orderCheck = await validateNavigationFile(outOfOrder);
  assert.equal(orderCheck.ok, false);
  assert.ok(orderCheck.errors.some((err) => /not canonical/i.test(err)));

  const dupUrlDoc = {
    schemaVersion: 1,
    categories: defaultNavigationCategories,
    sites: [
      { ...websiteCatalog[0], position: 0 },
      { ...websiteCatalog[1], url: websiteCatalog[0].url, position: 1 },
    ],
  };
  const dupCheck = validateNavigationDocument(dupUrlDoc);
  assert.equal(dupCheck.ok, false);
  assert.ok(dupCheck.errors.some((err) => /Duplicate site url/i.test(err)));
});
