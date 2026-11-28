import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDirectorySections } from '../apps/home/src/features/directory/lib/directory-sections.ts';

const catalog = [
  { id: 'public-one', section: 'websites' },
  { id: 'public-two', section: 'websites' },
  { id: 'tool-one', section: 'tools' },
  { id: 'tool-two', section: 'tools' },
];
const personal = [
  { id: 'custom:one', custom: true },
  { id: 'custom:two', custom: true },
];

function ids(sections) {
  return sections.map(({ id, sites }) => ({ id, sites: sites.map((site) => site.id) }));
}

test('favorites preserve saved order and remove selected public, tool and personal cards from lower sections', () => {
  assert.deepEqual(
    ids(buildDirectorySections(catalog, personal, ['custom:two', 'tool-one', 'public-two'])),
    [
      { id: 'favorites', sites: ['custom:two', 'tool-one', 'public-two'] },
      { id: 'websites', sites: ['public-one', 'custom:one'] },
      { id: 'tools', sites: ['tool-two'] },
    ],
  );
});

test('a temporarily missing catalog entry does not erase its saved favorite and returns when catalog loads', () => {
  const savedFavorites = ['public-one', 'custom:one'];
  assert.deepEqual(ids(buildDirectorySections([], personal, savedFavorites)), [
    { id: 'favorites', sites: ['custom:one'] },
    { id: 'websites', sites: ['custom:two'] },
  ]);
  assert.deepEqual(
    buildDirectorySections(catalog, personal, savedFavorites)[0].sites.map((site) => site.id),
    savedFavorites,
  );
  assert.deepEqual(savedFavorites, ['public-one', 'custom:one']);
});

test('unlisted tools cannot appear in favorites or empty tool sections and saved favorite IDs remain intact', () => {
  const toolIds = ['tool-trade', 'tool-atlas', 'tool-leveling'];
  const favorites = [...toolIds, 'public-one'];
  const legacy = toolIds.map((id) => ({ id, section: 'tools', hidden: false }));
  assert.deepEqual(ids(buildDirectorySections([catalog[0], ...legacy], [], favorites)), [
    { id: 'favorites', sites: ['public-one'] },
    { id: 'websites', sites: [] },
  ]);
  assert.deepEqual(favorites, [...toolIds, 'public-one']);
});
