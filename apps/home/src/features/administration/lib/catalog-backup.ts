import type { CatalogSite } from '../../../../shared/navigation-catalog';

export function downloadCatalogBackup(sites: CatalogSite[]): void {
  const exportedAt = new Date().toISOString();
  const snapshot = sites.map((site) => ({
    id: site.id,
    title: site.title,
    url: site.url,
    description: site.description,
    language: site.language,
    category: site.category,
    mark: site.mark,
    authorLabel: site.authorLabel,
    features: site.features,
    artwork: site.artwork,
    section: site.section,
    position: site.position,
    hidden: site.hidden,
    serverScope: site.serverScope,
    topics: site.topics,
  }));
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt, sites: snapshot }, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `poe2-page-catalog-${exportedAt.replace(/[:.]/g, '-')}.json`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
