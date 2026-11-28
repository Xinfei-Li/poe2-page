import {
  catalogSite,
  compareCatalogSites,
  isPublicCatalogSite,
  maxCatalogSites,
  type CatalogSite,
} from '../../../../shared/navigation-catalog.ts';

export function parseWebsiteCatalog(value: unknown): CatalogSite[] {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('网站目录格式不正确。');
  const { sites } = value as Record<string, unknown>;
  if (!Array.isArray(sites) || sites.length > maxCatalogSites)
    throw new Error('网站目录格式不正确。');
  const ids = new Set<string>();
  const catalog = sites.map((value) => {
    const site = catalogSite(value);
    if (!site || site.hidden || ids.has(site.id)) throw new Error('网站目录格式不正确。');
    ids.add(site.id);
    return site;
  });
  // Older deployments and browser caches may still contain the retired tool entries.
  return catalog.filter(isPublicCatalogSite).sort(compareCatalogSites);
}

export async function fetchWebsiteCatalog(signal: AbortSignal): Promise<CatalogSite[]> {
  const response = await fetch('/market/api/navigation/catalog', {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
  if (!response.ok) throw new Error('暂时无法读取网站目录。');
  return parseWebsiteCatalog(await response.json());
}
