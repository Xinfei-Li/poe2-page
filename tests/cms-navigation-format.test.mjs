import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import sites from '../src/data/sites.json' with { type: 'json' };
import { primaryPurposeFor } from '../src/scripts/purposes.ts';
import { ratingScore } from '../src/scripts/rating.ts';

test('CMS navigation formatter retains sparse flags and null groups across edits and reordering', () => {
  let format;
  const CMS = {
    registerCustomFormat(name, extension, registered) {
      assert.equal(name, 'json');
      assert.equal(extension, 'json');
      format = registered;
    },
  };
  runInNewContext(
    readFileSync(new URL('../public/admin/navigation-format.js', import.meta.url), 'utf8'),
    { CMS, siteRatingScore: ratingScore, window: { primaryPurposeFor } },
  );
  const original = structuredClone(sites);
  const sparse = original[0];
  delete sparse.needsProxy;
  sparse.hasPaidFeatures = false;
  sparse.homeGroup = null;
  delete sparse.primaryPurpose;
  const draft = format.fromFile(JSON.stringify(original));
  for (const site of draft) {
    for (const flag of ['needsProxy', 'requiresDownload', 'hasPaidFeatures']) site[flag] ??= false;
    if (site.homeGroup === null) delete site.homeGroup;
  }
  draft[0].needsProxy = true;
  draft.reverse();
  original[0].needsProxy = true;
  original.reverse();
  assert.deepEqual(JSON.parse(format.toFile(draft)), original);
  const reopened = JSON.parse(format.toFile(draft.at(-1)));
  assert.deepEqual(JSON.parse(format.toFile([reopened])), [original.at(-1)]);
  const metadata = { categories: [], schemaVersion: 1, dailyPicksLabel: '1/10' };
  assert.deepEqual(JSON.parse(format.toFile(format.fromFile(JSON.stringify(metadata)))), metadata);
});
