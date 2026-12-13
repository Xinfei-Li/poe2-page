const flags = ['needsProxy', 'requiresDownload', 'hasPaidFeatures'];

// The native array collection reads the whole file, then serializes the edited row
// before merging it back into the latest array. Keep sparse values with their row.
function readSite(site) {
  const absent = flags.filter((field) => !(field in site));
  if (site.homeGroup === null) absent.push('homeGroup');
  const primaryPurpose = window.primaryPurposeFor(site);
  if (!site.primaryPurpose) absent.push('primaryPurpose:' + primaryPurpose);
  return { ...site, primaryPurpose, cmsEmptyFields: absent.join(',') };
}

function writeSite({ cmsEmptyFields, cmsScore, ...site }) {
  if (window.isBanRiskSite?.(site)) {
    delete site.tier;
    delete site.homeGroup;
  }
  const original = (cmsEmptyFields ?? '').split(',');
  for (const flag of flags) {
    if (original.includes(flag) && site[flag] === false) delete site[flag];
  }
  if (original.includes('homeGroup') && !site.homeGroup) site.homeGroup = null;
  if (original.includes('primaryPurpose:' + site.primaryPurpose)) delete site.primaryPurpose;
  return site;
}

CMS.registerCustomFormat('json', 'json', {
  fromFile(text) {
    const data = JSON.parse(text);
    if (typeof rememberCatalogInput === 'function') rememberCatalogInput(text, data);
    return Array.isArray(data) ? data.map(readSite) : data;
  },
  toFile(data) {
    if (Array.isArray(data)) {
      const sites = data.map(writeSite);
      if (typeof checkPublication === 'function') checkPublication(sites);
      return JSON.stringify(sites, null, 2);
    }
    // Sveltia also uses this intermediate object to reopen the row without reloading.
    return JSON.stringify(data.id && data.url ? { ...data, cmsScore: undefined } : data, null, 2);
  },
});
