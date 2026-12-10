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
  assert.equal(primaryPurposeFor({ topics: ['tools'] }), 'utilities');
  assert.equal(primaryPurposeFor({}), 'utilities');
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
    primaryPurpose: i < 8 ? 'checking' : 'trade',
    homeGroup: undefined,
    section: 'websites',
    hidden: [0, 8, 9].includes(i),
  }));
  const section = buildDirectorySections(catalog, [], []).find((s) => s.id === 'websites');
  const groups = purposeSections(section.sites, true);
  assert.deepEqual(
    groups.map((g) => [g.key, g.total, g.sites.length, g.collapsible]),
    [
      ['checking', 7, 6, true],
      ['trade', 6, 6, false],
    ],
  );
  assert.deepEqual(
    groups[0].sites.map((s) => s.id),
    catalog.slice(1, 7).map((s) => s.id),
  );
  assert.equal(purposeSections(section.sites, true, new Set(['checking']))[0].sites.length, 7);
  assert.equal(purposeSections(section.sites, true, new Set(['trade']))[0].sites.length, 6);
  assert.equal(purposeSections(section.sites, false)[0].sites.length, 7);
});

test('each site appears in one purpose while secondary tags remain searchable', () => {
  const site = { ...sites[0], primaryPurpose: 'checking', topics: ['price-check', 'builds'] };
  const groups = purposeSections([site], false);
  assert.deepEqual(
    groups.map((g) => g.key),
    ['checking'],
  );
  assert.equal(groups.flatMap((g) => g.sites).length, 1);
  assert.ok(matchesWebsite(site, { ...defaultFilters, group: 'character' }));
  assert.ok(matchesWebsite(site, { ...defaultFilters, group: 'character', topic: 'builds' }));
  assert.ok(matchesWebsite({ ...site, topics: [] }, { ...defaultFilters, group: 'checking' }));
  assert.deepEqual(
    purposeSections(sites, false).map((g) => g.key),
    topicGroups.map((g) => g.key),
  );
});
