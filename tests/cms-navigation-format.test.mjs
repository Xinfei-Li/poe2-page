import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import catalog from '../src/data/navigation.json' with { type: 'json' };

test('CMS navigation formatter retains sparse flags and null groups across edits and reordering', () => {
  let format;
  const CMS = {
    registerCustomFormat(name, extension, registered) {
      assert.equal(name, 'navigation-json');
      assert.equal(extension, 'json');
      format = registered;
    },
  };
  runInNewContext(
    readFileSync(new URL('../public/admin/navigation-format.js', import.meta.url), 'utf8'),
    { CMS },
  );
  const original = structuredClone(catalog);
  const sparse = original.sites[0];
  delete sparse.needsProxy;
  sparse.hasPaidFeatures = false;
  sparse.homeGroup = null;
  const draft = format.fromFile(JSON.stringify(original));
  for (const site of draft.sites) {
    for (const flag of ['needsProxy', 'requiresDownload', 'hasPaidFeatures']) site[flag] ??= false;
    if (site.homeGroup === null) delete site.homeGroup;
  }
  draft.sites[0].needsProxy = true;
  draft.sites.reverse();
  original.sites[0].needsProxy = true;
  original.sites.reverse();
  assert.deepEqual(JSON.parse(format.toFile(draft)), original);
});
