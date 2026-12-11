import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchesWebsite,
  defaultFilters,
  badgeFilters,
  buildDirectorySections,
  activeFilters,
  clearFilter,
} from '../src/scripts/filters.ts';
import { navigationLanguages } from '../src/scripts/types.ts';

test('language filters use the supported language set of each badge', () => {
  const expected = {
    any: navigationLanguages,
    hans: ['zh-Hans', 'zh-Hans-Hant', 'zh-Hans-en', 'all'],
    hant: ['zh-Hant', 'zh-Hans-Hant', 'zh-Hant-en', 'all'],
    chinese: navigationLanguages.filter((language) => language !== 'en'),
    en: ['en', 'zh-Hant-en', 'zh-Hans-en', 'all'],
  };
  for (const [filter, matches] of Object.entries(expected)) {
    assert.deepEqual(
      navigationLanguages.filter((language) =>
        matchesWebsite({ language }, { ...defaultFilters, language: filter }),
      ),
      matches,
    );
  }
});

test('each badge treats missing as unmarked and only true as marked', () => {
  for (const { key } of badgeFilters) {
    for (const value of [true, false, undefined]) {
      for (const filter of ['any', 'yes', 'no']) {
        assert.equal(
          matchesWebsite({ [key]: value }, { ...defaultFilters, [key]: filter }),
          filter === 'any' || (filter === 'yes') === Boolean(value),
        );
      }
    }
  }
});

test('hidden price checkers stay out of grouped, favorite and ranked results', () => {
  const hidden = {
    id: 'hidden-fixture',
    hidden: true,
    topics: ['price-check'],
    section: 'websites',
  };
  for (const order of ['tier', 'editor']) {
    const sections = buildDirectorySections([hidden], [], [hidden.id], { order });
    assert.equal(sections.flatMap((section) => section.sites).length, 0);
  }
});

test('editor filter includes only recommended public sites, including favorites', () => {
  const sites = ['editor', 'first', 'good', 'backup', undefined].map((tier, index) => ({
    id: String(index),
    section: 'websites',
    tier,
  }));
  const personal = { id: 'custom:recommended', custom: true, tier: 'editor' };
  const filters = { ...defaultFilters, tier: 'editor' };
  assert.deepEqual(
    [...sites, personal].filter((site) => matchesWebsite(site, filters)),
    [sites[0]],
  );
  for (const order of ['tier', 'editor']) {
    const sections = buildDirectorySections(sites, [personal], ['0'], { order });
    const matches = sections
      .flatMap((section) => section.sites)
      .filter((site) => matchesWebsite(site, filters));
    assert.deepEqual(
      matches.map((site) => site.id),
      ['0'],
    );
  }
  assert.equal(matchesWebsite(sites[0], { ...defaultFilters, tier: 'all' }), true);
  const { tier, ...legacyFilters } = defaultFilters;
  assert.equal(matchesWebsite(personal, legacyFilters), true);
  assert.equal(matchesWebsite(sites[4], legacyFilters), true);
});

test('recommendation combines with every existing filter instead of replacing it', () => {
  const site = {
    title: '推荐查价',
    description: '物品行情',
    url: 'https://example.com',
    category: '工具',
    tier: 'editor',
    serverScope: 'universal',
    language: 'zh-Hans-en',
    topics: ['price-check'],
    requiresDownload: true,
    hasPaidFeatures: false,
    needsProxy: true,
  };
  const filters = {
    ...defaultFilters,
    tier: 'editor',
    scope: 'china',
    group: 'trade',
    topic: 'price-check',
    language: 'hans',
    requiresDownload: 'yes',
    hasPaidFeatures: 'no',
    needsProxy: 'yes',
    search: '推荐 查价',
  };
  assert.equal(matchesWebsite(site, filters), true);
  for (const [key, value] of Object.entries({
    tier: 'first',
    serverScope: 'global',
    language: 'en',
    topics: ['pob'],
    requiresDownload: false,
    hasPaidFeatures: true,
    needsProxy: false,
    title: '其他工具',
  })) {
    assert.equal(matchesWebsite({ ...site, [key]: value }, filters), false, key);
  }
});

test('active filters can be cleared independently and clearing a group clears its subtopic', () => {
  const filters = {
    ...defaultFilters,
    scope: 'global',
    tier: 'editor',
    group: 'trade',
    topic: 'currency',
    language: 'hans',
    needsProxy: 'no',
    search: '  PoE2  ',
  };
  assert.deepEqual(
    activeFilters(filters).map(({ key }) => key),
    ['search', 'scope', 'tier', 'group', 'topic', 'language', 'needsProxy'],
  );
  assert.equal(activeFilters(filters)[0].label, '搜索：PoE2');
  clearFilter(filters, 'tier');
  assert.equal(filters.tier, 'all');
  assert.equal(filters.scope, 'global');
  clearFilter(filters, 'topic');
  assert.equal(filters.group, 'trade');
  filters.topic = 'currency';
  clearFilter(filters, 'group');
  assert.equal(filters.group, 'all');
  assert.equal(filters.topic, 'all');
  assert.equal(filters.language, 'hans');
  for (const { key } of activeFilters(filters)) clearFilter(filters, key);
  assert.deepEqual(filters, defaultFilters);
  assert.deepEqual(activeFilters(filters), []);
});
