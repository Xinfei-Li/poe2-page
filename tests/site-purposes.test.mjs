import assert from 'node:assert/strict';
import test from 'node:test';
import { primaryPurposeFor, purposeSections, topicGroups } from '../src/scripts/purposes.ts';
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
  const site = { ...sites[0], primaryPurpose: 'trade', topics: ['price-check', 'builds'] };
  const groups = purposeSections([site], false);
  assert.deepEqual(
    groups.map((g) => g.key),
    ['trade'],
  );
  assert.equal(groups.flatMap((g) => g.sites).length, 1);
  assert.ok(matchesWebsite(site, { ...defaultFilters, group: 'character' }));
  assert.ok(matchesWebsite(site, { ...defaultFilters, group: 'character', topic: 'builds' }));
  assert.ok(matchesWebsite({ ...site, topics: [] }, { ...defaultFilters, group: 'trade' }));
  assert.deepEqual(
    purposeSections(sites, false).map((g) => g.key),
    topicGroups.map((g) => g.key),
  );
});

test('six purposes keep the confirmed order and labels', () => {
  assert.deepEqual(
    topicGroups.map((g) => [g.key, g.label]),
    [
      ['trade', '交易与查价'],
      ['character', '角色构筑'],
      ['filters', '过滤器'],
      ['crafting', '做装与工具'],
      ['guides', '攻略资料'],
      ['news', '资讯社区'],
    ],
  );
  assert.deepEqual(topicGroups.find((g) => g.key === 'filters').topics, ['filters']);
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

test('every catalog entry stores one of the six current purposes', () => {
  const keys = new Set(topicGroups.map((g) => g.key));
  for (const site of sites) assert.ok(keys.has(site.primaryPurpose), site.id);
});
