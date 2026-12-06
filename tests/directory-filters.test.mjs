import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchesWebsite,
  defaultFilters,
  badgeFilters,
  buildDirectorySections,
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
  for (const sortByRating of [true, false]) {
    const sections = buildDirectorySections([hidden], [], [hidden.id], { sortByRating });
    assert.equal(sections.flatMap((section) => section.sites).length, 0);
  }
});
