import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readPreferences,
  normalizeWebsite,
  persistPreferences,
  emptyPreferences,
  STORAGE_KEY,
} from '../apps/home/src/features/personal-navigation/lib/navigation.ts';

const site = {
  id: 'custom:one',
  title: '资料站',
  url: 'https://example.com/',
  description: '制作资料',
  language: 'zh-Hant',
};
test('stored navigation restores preferences while discarding malicious links and duplicated personal records', () => {
  const data = readPreferences(
    JSON.stringify({
      version: 1,
      size: 'small',
      favorites: ['custom:one', 'custom:one'],
      websites: [
        site,
        site,
        { ...site, id: 'custom:bad', url: 'javascript:alert(1)' },
        { ...site, id: 'tool-trade' },
      ],
    }),
  );
  assert.equal(data.size, 'small');
  assert.deepEqual(data.favorites, ['custom:one']);
  assert.equal(data.websites.length, 1);
  assert.equal(data.websites[0].language, 'zh-Hant');
  assert.equal(data.websites[0].custom, true);
});
test('website normalization uses the same public URL and field validation as the inbox', () => {
  assert.equal(
    normalizeWebsite({ ...site, title: '  资料站  ', url: 'EXAMPLE.com/path' }).url,
    'https://example.com/path',
  );
  for (const url of [
    'javascript:alert(1)',
    'https://user:secret@example.com',
    'http://127.1',
    'https://home.internal/',
    'http://[::1]/',
  ])
    assert.throws(() => normalizeWebsite({ ...site, url }));
  assert.throws(() => normalizeWebsite({ ...site, title: 'name\u0000' }));
});
test('unknown storage versions and corrupt JSON are reported instead of silently accepting foreign data', () => {
  assert.throws(() => readPreferences('{'));
  assert.throws(() => readPreferences('{"version":2}'));
  assert.deepEqual(readPreferences(null), {
    version: 1,
    size: 'medium',
    favorites: [],
    websites: [],
  });
});

test('an intentional edit keeps the original damaged archive, and refuses replacement when recovery cannot be saved', () => {
  const damaged = '{"version":1,';
  const data = new Map([[STORAGE_KEY, damaged]]);
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  persistPreferences(storage, emptyPreferences());
  assert.equal(
    [...data.entries()].find(([key]) => key.startsWith(`${STORAGE_KEY}.recovery.`))[1],
    damaged,
  );
  assert.equal(readPreferences(data.get(STORAGE_KEY)).size, 'medium');
  data.set(STORAGE_KEY, damaged);
  assert.throws(() =>
    persistPreferences(
      {
        getItem: storage.getItem,
        setItem: () => {
          throw new Error('Quota exceeded');
        },
      },
      emptyPreferences(),
    ),
  );
  assert.equal(data.get(STORAGE_KEY), damaged);
});
