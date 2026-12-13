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
await cp('src/styles/cms-inline-order.css', 'public/admin/vendor/inline-order.css');
await build({
  entryPoints: ['src/scripts/cms-purposes.ts'],
  outfile: 'public/admin/vendor/purposes.js',
  bundle: true,
  format: 'iife',
});

// 5.6.2 has no public selected-entry action hook. Expose just the native
// collection selection and bulk-edit transaction used by its own toolbar.
// The names below come from the package's source map. Fail closed on upgrade.
const vendor = 'public/admin/vendor/sveltia-cms.js';
const cms = await readFile(vendor, 'utf8');
if (
  createHash('sha256').update(cms).digest('hex') !==
  'ca2167ec4a181e6667e6161b81c8d8181ec5e3540f66fb5451451c9c4a5a07f3'
) {
  throw new Error('Review the Sveltia collection adapters before upgrading CMS.');
}
await writeFile(
  vendor,
  cms
    // Keep ordinary collection rows and their columns while an inline order is
    // previewed. The adapter only rearranges entries within each native group.
    .replace(
      'return j2t(z2t.current,e,n,T$.current,E$.current)',
      'const groups=j2t(z2t.current,e,n,T$.current,E$.current);return e.name==="sites"?window.orderSiteGroups(groups,oZ.current.siteInlineOrder):groups',
    )
    .replace(
      'Xd(e,{get"aria-rowindex"(){return R(r)},get"aria-label"(){return R(i)},onChange:',
      'Xd(e,{get"data-site-entry"(){return t.collection.name==="sites"?t.entry.id:undefined},get"aria-rowindex"(){return R(r)},get"aria-label"(){return R(i)},onChange:',
    )
    .replace(
      'onclick:()=>{ZU(LU(t.collection.name,t.entry.subPath),{transitionType:`forwards`})}',
      'onclick:()=>{if(t.collection.name!=="sites")ZU(LU(t.collection.name,t.entry.subPath),{transitionType:`forwards`})}',
    )
    .replace('W(p,e=>{R(g)&&e(m)})', 'W(p,e=>{R(g)&&fw.current?.name!=="sites"&&e(m)})')
    // Native group headings use raw values. Use the same labels and ordering
    // as the homepage for this field, without changing row identities.
    .replace(
      'return i?.key===a&&i.order===`descending`&&l.reverse(),l},g$=',
      'return i?.key===a&&i.order===`descending`&&l.reverse(),s==="sites"&&a==="primaryPurpose"?window.groupSitePurposes(l):l},g$=',
    )
    // The sites collection has mobile bulk actions too. Keep its native row
    // checkboxes on small screens; other collections retain Sveltia defaults.
    .replace(
      'r()&&!(tW.isSmallScreen||tW.isMediumScreen)&&e(u)',
      'r()&&(t.collection.name==="sites"||!(tW.isSmallScreen||tW.isMediumScreen))&&e(u)',
    )
    // createArrayItemEntry is shared by the Git file cache, local reads and saved rows.
    // Project the derived primary purpose onto the editor entry without modifying the repository item.
    .replace(
      'd=u?CM(u,a,o):void 0',
      'd=u?CM(e.name==="sites"?{...u,primaryPurpose:window.primaryPurposeFor(u)}:u,a,o):void 0',
    )
    // setReorderMode clears filters for collections with numbered order fields.
    // sites uses arrayOrder: the native writer checks each source index and only
    // permutes the supplied slots in the complete file.
    .replace(
      't.filters?.length&&(r.filters=[])',
      'fw.current?.name!=="sites"&&t.filters?.length&&(r.filters=[])',
    )
    // In the secondary toolbar, use Sveltia's SearchBar in the spacer slot.
    // Keep the query in the collection view that the CMS snapshots and restores.
    .replace(
      'Pd(l,{flex:!0});var u=F(l,2);{let e=k(()=>!R(a)||!ZN.current.length)',
      () =>
        'W(l,render=>{if(R(r)==="sites")render(anchor=>ff(anchor,{dir:"auto",flex:true,' +
        'ariaLabel:"搜索网站条目",placeholder:"搜索网站条目","aria-controls":"entry-list",' +
        'get value(){return oZ.current.siteQuery??""},set value(siteQuery){oZ.current={...oZ.current,siteQuery}}}));' +
        'else render(anchor=>Pd(anchor,{flex:true}),1)});var u=F(l,2);{let e=k(()=>!R(a)||!ZN.current.length)',
    )
    // Apply the query to the native filteredEntries store before grouping, so
    // virtualized rows, selection and manual sorting all see the same entries.
    .replace(
      'return n?D2t(t,e,n,T$.current):t',
      () =>
        'const entries=n?D2t(t,e,n,T$.current):t;return e?.name==="sites"?' +
        'window.searchSiteEntries(entries,e._i18n.defaultLocale,oZ.current.siteQuery,oZ.current.sitePurpose):entries',
    )
    .replace(
      'J(`reorder_entries`)),r=k(()=>!O$.current.length)',
      () =>
        'J(`reorder_entries`)),r=k(()=>fw.current?.name==="sites"?z2t.current.length<2:!O$.current.length)',
    )
    // The app shell toggles its entrance page through view transitions. A
    // transition's update callback can run after a newer state was applied
    // directly (cached site data loads before the first frame), so a stale
    // "backwards" callback would hide the loaded editor forever. Apply the
    // current state whenever any queued callback runs.
    .replace(
      'I(()=>{NE.current&&BP.account?YU(`forwards`,()=>{j(n,!0)}):YU(`backwards`,()=>{j(n,!1)})})',
      'I(()=>{let s=()=>{j(n,!!(NE.current&&BP.account))};NE.current&&BP.account?YU(`forwards`,s):YU(`backwards`,s)})',
    )
    .replace(
      'window.CMS=kxt,',
      () =>
        'window.siteSelection={get collection(){return fw.current},get entries(){return AM.current},' +
        'get purpose(){return oZ.current.sitePurpose??"all"},set purpose(sitePurpose){AM.current=[];oZ.current={...oZ.current,sitePurpose}},' +
        'get readonly(){return j$.current.readonly},get items(){return EM.get("src/data/sites.json")},' +
        'get groups(){return M$.current},get view(){return oZ.current},' +
        'set view(value){oZ.current=value},get canReorder(){return j$.current.canReorder},' +
        'entryPath(entry){return "#"+LU("sites",entry.subPath)},' +
        'saveOrder(args){if(WR({collection:args.collection})||!j$.current.canReorder)return Promise.resolve(0);return Jyt(args)},' +
        'clear(){AM.current=[]},save:J4t},window.CMS=kxt,',
    ),
);
