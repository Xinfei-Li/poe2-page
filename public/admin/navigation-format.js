const optionalFlags = ['needsProxy', 'requiresDownload', 'hasPaidFeatures'];

// Keep each site's original empty-value representation with it during list edits and reordering.
CMS.registerCustomFormat('navigation-json', 'json', {
  fromFile(text) {
    const document = JSON.parse(text);
    for (const site of document.sites) {
      const absent = optionalFlags.filter((field) => !(field in site));
      if (site.homeGroup === null) absent.push('homeGroup');
      site.cmsEmptyFields = absent.join(',');
    }
    return document;
  },
  toFile(document) {
    const sites = document.sites.map(({ cmsEmptyFields, ...site }) => {
      const original = (cmsEmptyFields ?? '').split(',');
      for (const flag of optionalFlags) {
        if (original.includes(flag) && site[flag] === false) delete site[flag];
      }
      if (original.includes('homeGroup') && !site.homeGroup) site.homeGroup = null;
      return site;
    });
    return JSON.stringify({ ...document, sites }, null, 2);
  },
});
