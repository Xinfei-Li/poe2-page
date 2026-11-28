import { isPublicCatalogSite, type CatalogSite } from '../../../../shared/navigation-catalog.ts';
import type { Website } from '../../../types/navigation.ts';

export interface DirectorySection {
  id: 'favorites' | 'websites' | 'tools';
  title: string;
  number: string;
  sites: Website[];
  empty: string;
}

export function buildDirectorySections(
  catalog: CatalogSite[],
  personalWebsites: Website[],
  favoriteIds: string[],
): DirectorySection[] {
  const publicSites = catalog.filter(isPublicCatalogSite);
  const allWebsites: Website[] = [...publicSites, ...personalWebsites];
  const favorites = favoriteIds.flatMap((id) => allWebsites.find((site) => site.id === id) ?? []);
  const commonWebsites = publicSites.filter((site) => site.section === 'websites');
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
    {
      id: 'websites',
      title: '常用网站',
      number: '02',
      sites: [...commonWebsites, ...personalWebsites].filter(
        (site) => !favoriteIds.includes(site.id),
      ),
      empty: '暂无网站。',
    },
  ];
  if (toolWebsites.length)
    sections.push({
      id: 'tools',
      title: '工具目录',
      number: '03',
      sites: toolWebsites,
      empty: '暂无工具。',
    });
  return sections;
}
