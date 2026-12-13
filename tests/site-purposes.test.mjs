import assert from 'node:assert/strict';
import test from 'node:test';
import { primaryPurposeFor, purposeSections, topicGroups } from '../src/scripts/purposes.ts';
import {
  legacyTopicAliases,
  siteTopics,
  topicGroupFor,
  topicLabels,
  topicLinkTarget,
} from '../src/scripts/topics.ts';
import { buildDirectorySections, defaultFilters, matchesWebsite } from '../src/scripts/filters.ts';
import { validateNavigationSite } from '../src/server/navigation-schema.ts';
import sites from '../src/data/sites.json' with { type: 'json' };

test('primary purpose preserves tag order, legacy aliases and explicit choices', () => {
  assert.equal(primaryPurposeFor({ topics: ['builds', 'market'] }), 'character');
  assert.equal(primaryPurposeFor({ topics: ['economy', 'builds'] }), 'trade');
  assert.equal(primaryPurposeFor({ topics: ['documents'] }), 'guides');
  assert.equal(primaryPurposeFor({ topics: ['tools'] }), 'crafting');
  assert.equal(primaryPurposeFor({}), 'crafting');
  assert.equal(primaryPurposeFor({ primaryPurpose: 'news', topics: ['builds'] }), 'news');
  assert.equal(validateNavigationSite({ ...sites[0], primaryPurpose: 'invalid' }), null);
  const legacy = { ...sites[0] };
  delete legacy.primaryPurpose;
  assert.ok(validateNavigationSite(legacy));
});

test('six public entries have no expander, seven have independent expansion, hidden entries never take a slot', () => {
  const catalog = Array.from({ length: 16 }, (_, i) => ({
    ...sites[0],
    id: 'fixture-' + i,
    primaryPurpose: i < 8 ? 'trade' : 'character',
    homeGroup: undefined,
    section: 'websites',
    hidden: [0, 8, 9].includes(i),
  }));
  const section = buildDirectorySections(catalog, [], []).find((s) => s.id === 'websites');
  const groups = purposeSections(section.sites, true);
  assert.deepEqual(
    groups.map((g) => [g.key, g.total, g.sites.length, g.collapsible]),
    [
      ['trade', 7, 6, true],
      ['character', 6, 6, false],
    ],
  );
  assert.deepEqual(
    groups[0].sites.map((s) => s.id),
    catalog.slice(1, 7).map((s) => s.id),
  );
  assert.equal(purposeSections(section.sites, true, new Set(['trade']))[0].sites.length, 7);
  assert.equal(purposeSections(section.sites, true, new Set(['character']))[0].sites.length, 6);
  assert.equal(purposeSections(section.sites, false)[0].sites.length, 7);
});

test('each site appears in one purpose while secondary tags remain searchable', () => {
  const site = { ...sites[0], primaryPurpose: 'trade', topics: ['price-check', 'build-ref'] };
  const groups = purposeSections([site], false);
  assert.deepEqual(
    groups.map((g) => g.key),
    ['trade'],
  );
  assert.equal(groups.flatMap((g) => g.sites).length, 1);
  assert.ok(matchesWebsite(site, { ...defaultFilters, group: 'character' }));
  assert.ok(matchesWebsite(site, { ...defaultFilters, group: 'character', topic: 'build-ref' }));
  assert.ok(!matchesWebsite(site, { ...defaultFilters, group: 'character', topic: 'pob' }));
  assert.ok(matchesWebsite({ ...site, topics: [] }, { ...defaultFilters, group: 'trade' }));
  assert.deepEqual(
    purposeSections(sites, false).map((g) => g.key),
    topicGroups.map((g) => g.key),
  );
});

test('six regular purposes retain their order with the risk purpose last', () => {
  assert.deepEqual(
    topicGroups.map((g) => [g.key, g.label]),
    [
      ['trade', '交易与查价'],
      ['character', '角色构筑'],
      ['filters', '过滤器'],
      ['crafting', '做装与工具'],
      ['guides', '攻略资料'],
      ['news', '资讯社区'],
      ['ban-risk', '封号风险'],
    ],
  );
  assert.deepEqual(
    topicGroups.map((g) => [g.key, g.topics.map((topic) => [topic, topicLabels[topic]])]),
    [
      [
        'trade',
        [
          ['price-check', '查价器'],
          ['market', '市集交易'],
          ['currency', '通货行情'],
        ],
      ],
      [
        'character',
        [
          ['pob', 'PoB 模拟'],
          ['build-ref', 'BD 参考'],
          ['passives', '天赋规划'],
        ],
      ],
      [
        'filters',
        [
          ['filter-preset', '现成规则'],
          ['filter-editor', '在线定制'],
        ],
      ],
      [
        'crafting',
        [
          ['crafting', '做装模拟'],
          ['regex', '正则搜索'],
          ['toolbox', '综合工具'],
          ['planning', '玩法规划'],
          ['cosmetics', '外观与折扣'],
        ],
      ],
      [
        'guides',
        [
          ['campaign', '剧情开荒'],
          ['mechanics', '机制攻略'],
          ['database', '数据库速查'],
        ],
      ],
      [
        'news',
        [
          ['official', '官方资讯'],
          ['community', '玩家社区'],
        ],
      ],
      [
        'ban-risk',
        [
          ['rmt', '现实货币交易'],
          ['client-mod', '客户端修改'],
          ['multibox', '多开'],
        ],
      ],
    ],
  );
  // Every topic belongs to exactly one group, and each group has 2–5 topics.
  assert.deepEqual(topicGroups.flatMap((g) => g.topics).sort(), [...siteTopics].sort());
  for (const group of topicGroups) {
    assert.ok(group.topics.length >= 2 && group.topics.length <= 5, group.key);
  }
});

test('legacy purpose ids checking, utilities and the tools tag resolve to the new groups', () => {
  assert.equal(primaryPurposeFor({ primaryPurpose: 'utilities', topics: ['builds'] }), 'crafting');
  assert.equal(primaryPurposeFor({ primaryPurpose: 'checking', topics: ['price-check'] }), 'trade');
  assert.equal(
    primaryPurposeFor({ primaryPurpose: 'checking', topics: ['filters', 'price-check'] }),
    'filters',
  );
  assert.equal(primaryPurposeFor({ primaryPurpose: 'checking', topics: ['regex'] }), 'crafting');
  // A tag outside the successors of 查价与过滤 does not pull the entry elsewhere.
  assert.equal(
    primaryPurposeFor({ primaryPurpose: 'checking', topics: ['builds', 'filters'] }),
    'filters',
  );
  assert.equal(primaryPurposeFor({ primaryPurpose: 'checking' }), 'trade');
  assert.equal(primaryPurposeFor({ topics: ['tools', 'builds'] }), 'crafting');

  const saved = (primaryPurpose, topics) =>
    validateNavigationSite({ ...sites[0], primaryPurpose, topics })?.primaryPurpose;
  assert.equal(saved('checking', ['filters']), 'filters');
  assert.equal(saved('checking', ['price-check', 'filters']), 'trade');
  assert.equal(saved('utilities', ['hideout']), 'crafting');
  assert.equal(saved('crafting', ['builds']), 'crafting');
  assert.equal(validateNavigationSite({ ...sites[0], primaryPurpose: 'tools' }), null);

  const legacySite = { ...sites[0], primaryPurpose: 'checking', topics: ['filters'] };
  assert.deepEqual(
    purposeSections([legacySite], false).map((g) => g.key),
    ['filters'],
  );
  assert.ok(matchesWebsite(legacySite, { ...defaultFilters, group: 'filters' }));
  assert.ok(!matchesWebsite(legacySite, { ...defaultFilters, group: 'trade' }));
});

test('every catalog entry stores a current purpose', () => {
  const keys = new Set(topicGroups.map((g) => g.key));
  for (const site of sites) assert.ok(keys.has(site.primaryPurpose), site.id);
});

test('retired topic ids resolve to their successors in data, CMS saves and links', () => {
  assert.deepEqual(legacyTopicAliases, {
    builds: 'build-ref',
    filters: 'filter-preset',
    exchange: 'currency',
    trends: 'currency',
    hideout: 'cosmetics',
    economy: 'currency',
    documents: 'mechanics',
    tools: 'toolbox',
  });
  for (const [legacy, current] of Object.entries(legacyTopicAliases)) {
    assert.equal(topicGroupFor(legacy), topicGroupFor(current), legacy);
  }
  const saved = (topics) => validateNavigationSite({ ...sites[0], topics })?.topics;
  assert.deepEqual(saved(['database', 'builds']), ['database', 'build-ref']);
  assert.deepEqual(saved(['exchange', 'trends', 'hideout']), ['currency', 'cosmetics']);
  assert.deepEqual(saved(['tools', 'documents']), ['toolbox', 'mechanics']);
  assert.equal(validateNavigationSite({ ...sites[0], topics: ['not-a-topic'] }), null);
  assert.equal(validateNavigationSite({ ...sites[0], topics: ['builds', 'builds'] }), null);

  // Narrow retired ids select their successor; broad ones select the whole group.
  assert.deepEqual(topicLinkTarget('exchange'), { group: 'trade', topic: 'currency' });
  assert.deepEqual(topicLinkTarget('trends'), { group: 'trade', topic: 'currency' });
  assert.deepEqual(topicLinkTarget('hideout'), { group: 'crafting', topic: 'cosmetics' });
  assert.deepEqual(topicLinkTarget('economy'), { group: 'trade', topic: 'all' });
  assert.deepEqual(topicLinkTarget('filters'), { group: 'filters', topic: 'all' });
  assert.deepEqual(topicLinkTarget('builds'), { group: 'character', topic: 'all' });
  assert.deepEqual(topicLinkTarget('documents'), { group: 'guides', topic: 'all' });
  assert.deepEqual(topicLinkTarget('tools'), { group: 'crafting', topic: 'all' });
  assert.deepEqual(topicLinkTarget('pob'), { group: 'character', topic: 'pob' });
  assert.equal(topicLinkTarget('not-a-topic'), undefined);
  assert.equal(topicLinkTarget(null), undefined);
});

test('every catalog entry has 1–3 current topics led by its own primary purpose', () => {
  const retired = new Set(Object.keys(legacyTopicAliases));
  for (const site of sites) {
    assert.ok(site.topics.length >= 1 && site.topics.length <= 3, site.id);
    assert.equal(new Set(site.topics).size, site.topics.length, site.id);
    for (const topic of site.topics) {
      assert.ok(siteTopics.includes(topic), `${site.id}: ${topic}`);
      assert.ok(!retired.has(topic), `${site.id}: ${topic}`);
    }
    assert.equal(topicGroupFor(site.topics[0]), site.primaryPurpose, site.id);
  }
  const byId = new Map(sites.map((site) => [site.id, site]));
  // 数据库速查 is reserved for real databases and lookup sites.
  for (const id of ['poe-ninja', 'sidekick', 'caimogu-poe2', 'caimogu-poe2-cn']) {
    assert.ok(!byId.get(id).topics.includes('database'), id);
  }
  for (const id of ['poe2db', 'poe2-skills', 'workbuddy-beasts', 'craft-of-exile']) {
    assert.ok(byId.get(id).topics.includes('database'), id);
  }
  for (const id of ['pob2', 'pobr', 'pob-cool-poe2', 'webpob', 'pobzh-poe2', 'solved-exile-poe2']) {
    assert.equal(byId.get(id).topics[0], 'pob', id);
  }
  for (const id of [
    'poe-ninja',
    'poe-ninja-mirror',
    'mobalytics',
    'd2core-poe2',
    'devilcat-poe2',
    'maxroll-poe2',
  ]) {
    assert.equal(byId.get(id).topics[0], 'build-ref', id);
  }
  for (const id of ['filterblade', 'chromatic-poe']) {
    assert.equal(byId.get(id).topics[0], 'filter-editor', id);
  }
  assert.deepEqual(byId.get('poe2-re').topics, ['regex']);
  assert.ok(byId.get('shiji-luopan').topics.some((topic) => topicGroupFor(topic) === 'filters'));
});

test('CMS topic dropdown lists exactly the current topics with group-prefixed labels', async () => {
  const { readFileSync } = await import('node:fs');
  const yml = readFileSync(new URL('../public/admin/config.yml', import.meta.url), 'utf8');
  const block = yml.slice(yml.indexOf('name: topics'), yml.indexOf('name: tier'));
  assert.match(block, /max: 3/);
  const options = [...block.matchAll(/\{ label: (.+?), value: ([a-z-]+) \}/g)].map((m) => [
    m[2],
    m[1],
  ]);
  assert.deepEqual(
    options,
    topicGroups.flatMap((group) =>
      group.topics.map((topic) => [topic, `${group.label} · ${topicLabels[topic]}`]),
    ),
  );
});
