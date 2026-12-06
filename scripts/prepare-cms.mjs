import { build } from 'esbuild';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

await cp('node_modules/@sveltia/cms/dist', 'public/admin/vendor', {
  recursive: true,
  filter: (source) => !source.endsWith('.map'),
});

await build({
  entryPoints: ['src/scripts/cms-preview.js'],
  outfile: 'public/admin/vendor/card-preview.js',
  bundle: true,
  format: 'iife',
});
await cp('src/styles/home.css', 'public/admin/vendor/home.css');

// 5.6.2 has no public selected-entry action hook. Expose just the native
// collection selection and bulk-edit transaction used by its own toolbar.
// The names below come from the package's source map. Fail closed on upgrade.
const vendor = 'public/admin/vendor/sveltia-cms.js';
const cms = await readFile(vendor, 'utf8');
if (
  createHash('sha256').update(cms).digest('hex') !==
  'ca2167ec4a181e6667e6161b81c8d8181ec5e3540f66fb5451451c9c4a5a07f3'
) {
  throw new Error('Review the Sveltia selection adapter before upgrading CMS.');
}
await writeFile(
  vendor,
  cms
    // createArrayItemEntry is shared by the Git file cache, local reads and saved rows.
    // Project the score onto the editor entry without modifying the repository item.
    .replace(
      'd=u?CM(u,a,o):void 0',
      'd=u?CM(e.name==="sites"?{...u,cmsScore:window.siteRatingScore(u.rating)??"待核验"}:u,a,o):void 0',
    )
    .replace(
      'window.CMS=kxt,',
      () =>
        'window.siteSelection={get collection(){return fw.current},get entries(){return AM.current},' +
        'get readonly(){return j$.current.readonly},get items(){return EM.get("src/data/sites.json")},' +
        'clear(){AM.current=[]},save:J4t},window.CMS=kxt,',
    ),
);
