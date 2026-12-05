import assert from 'node:assert/strict';
import test from 'node:test';
import nav from '../src/data/navigation.json' with { type: 'json' };
import { ratingLabel, ratingScore } from '../src/scripts/rating.ts';
import { buildDirectorySections } from '../src/scripts/filters.ts';
import { validateNavigationSite } from '../src/server/navigation-schema.ts';

test('weighted editorial rating requires evidence and all three integer levels', () => {
  const base = { note: '依据', fit: 1, reliability: 3, ease: 5 };
  assert.equal(ratingLabel(base), '5.2');
  assert.equal(ratingLabel({ ...base, fit: 5, reliability: 5 }), '10');
  for (const ease of [undefined, 0, 1.5, 6, '5'])
    assert.equal(ratingScore({ ...base, ease }), null);
  assert.equal(ratingScore({ ...base, note: ' ' }), null);
  assert.equal(ratingLabel(), '待核验');
  assert.equal(validateNavigationSite({ ...nav.sites[0], rating: { ...base, ease: 6 } }), null);
  assert.ok(validateNavigationSite({ ...nav.sites[0], rating: undefined }));
});

test('every editorial entry has a review or a reason; sorted ties follow CMS order across groups', () => {
  for (const site of nav.sites) {
    if (site.rating) assert.ok(site.rating.note.trim(), site.id);
    else assert.equal(ratingLabel(site.rating), '待核验', site.id);
  }
  const base = nav.sites[0];
  const sites = ['pending', 'second', 'first'].map((id, i) => ({
    ...base,
    id,
    rating: i ? { note: id, fit: 4, reliability: 5, ease: 3 } : undefined,
  }));
  const [ranked] = buildDirectorySections(sites, [], ['first'], { sortByRating: true });
  assert.deepEqual(
    ranked.sites.map((s) => s.id),
    ['second', 'first', 'pending'],
  );
});
