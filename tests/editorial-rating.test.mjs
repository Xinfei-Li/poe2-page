import assert from 'node:assert/strict';
import test from 'node:test';
import nav from '../src/data/navigation.json' with { type: 'json' };
import { ratingExplanation, ratingLabel, ratingScore } from '../src/scripts/rating.ts';
import { buildDirectorySections } from '../src/scripts/filters.ts';
import { validateNavigationSite } from '../src/server/navigation-schema.ts';

test('weighted editorial rating requires evidence and all three integer levels', () => {
  const base = { note: '依据', fit: 1, reliability: 3, ease: 5 };
  assert.equal(ratingExplanation(base), '用途 1×40% + 可信度 3×40% + 便利度 5×20% = 2.6');
  assert.equal(ratingExplanation({ note: '缺少来源', fit: 5 }), '待核验：缺少来源');
  assert.match(ratingExplanation(), /待核验：尚缺/);
  assert.equal(ratingLabel(base), '2.6 / 5');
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
