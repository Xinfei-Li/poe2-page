import {
  serverScopeLabels,
  topicLabels,
  type CatalogSite,
  type ServerScope,
  type SiteTopic,
  type Website,
} from './types.ts';

export const FEATURED_SECTION_TITLE = '站长精选';
export const FEATURED_SECTION_HINT = '经典好用 · 站长长期推荐';

const unlistedToolIds = new Set(['tool-trade', 'tool-atlas', 'tool-leveling']);

export type ScopeFilter = 'all' | Exclude<ServerScope, 'unknown'>;
export type TopicFilter = 'all' | SiteTopic;

export interface DirectoryFilters {
  search: string;
  scope: ScopeFilter;
  topic: TopicFilter;
}

export interface DirectorySection {
  id: 'favorites' | 'featured' | 'websites' | 'tools';
  title: string;
  number: string;
  sites: Website[];
  empty: string;
}

export function isPublicCatalogSite(site: Pick<CatalogSite, 'id' | 'hidden'>): boolean {
  return !site.hidden && !unlistedToolIds.has(site.id);
}

export function siteDomain(url: string): string {
  try {
    return url.startsWith('/') ? 'poe2.page' : new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function buildDirectorySections(
  catalog: CatalogSite[],
  personalWebsites: Website[],
  favoriteIds: string[],
  options: { groupFeatured?: boolean } = {},
): DirectorySection[] {
  const { groupFeatured = true } = options;
  const publicSites = [...catalog]
    .filter(isPublicCatalogSite)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const allWebsites: Website[] = [...publicSites, ...personalWebsites];
  const favorites = favoriteIds.flatMap((id) => {
    const found = allWebsites.find((site) => site.id === id);
    return found ? [found] : [];
  });
  const featuredWebsites = groupFeatured
    ? publicSites.filter(
        (site) => site.featured && site.section === 'websites' && !favoriteIds.includes(site.id),
      )
    : [];
  const commonWebsites = publicSites.filter(
    (site) => site.section === 'websites' && !(groupFeatured && site.featured),
  );
  const toolWebsites = publicSites.filter(
    (site) => site.section === 'tools' && !favoriteIds.includes(site.id),
  );
  const sections: DirectorySection[] = [
    {
      id: 'favorites',
      title: '最爱的网站',
      number: '01',
      sites: favorites,
      empty: '点击卡片上的星标，将网站放在这里。',
    },
  ];
  let sectionNumber = 2;
  const nextNumber = () => String(sectionNumber++).padStart(2, '0');
  if (featuredWebsites.length) {
    sections.push({
      id: 'featured',
      title: FEATURED_SECTION_TITLE,
      number: nextNumber(),
      sites: featuredWebsites,
      empty: '暂无精选网站。',
    });
  }
  sections.push({
    id: 'websites',
    title: '常用网站',
    number: nextNumber(),
    sites: [
      ...commonWebsites.filter((site) => !favoriteIds.includes(site.id)),
      ...personalWebsites.filter((site) => !favoriteIds.includes(site.id)),
    ],
    empty: '暂无网站。',
  });
  if (toolWebsites.length) {
    sections.push({
      id: 'tools',
      title: '工具目录',
      number: nextNumber(),
      sites: toolWebsites,
      empty: '暂无工具。',
    });
  }
  return sections;
}

export function matchesWebsite(site: Website, filters: DirectoryFilters): boolean {
  const scope = site.serverScope ?? 'unknown';
  if (
    filters.scope !== 'all' &&
    !(site.custom && scope === 'unknown') &&
    scope !== filters.scope &&
    !(['china', 'global'].includes(filters.scope) && scope === 'universal')
  ) {
    return false;
  }
  if (
    filters.topic !== 'all' &&
    !(site.custom && !site.topics?.length) &&
    !site.topics?.includes(filters.topic)
  ) {
    return false;
  }
  const words = filters.search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [
    site.title,
    site.description,
    site.url,
    site.category,
    site.authorLabel ?? '',
    ...(site.features ?? []),
    ...(site.topics ?? []).map((topic) => topicLabels[topic]),
    serverScopeLabels[scope],
  ]
    .join(' ')
    .toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}
