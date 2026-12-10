import { topicGroupFor, type TopicGroup } from './topics.ts';
import { primaryPurposeFor } from './purposes.ts';
import { ratingScore } from './rating.ts';
import {
  serverScopeLabels,
  topicLabels,
  type CatalogSite,
  type ServerScope,
  type SiteTopic,
  type SiteLanguage,
  type Website,
} from './types.ts';

export const DAILY_SECTION_TITLE = '站长每日推荐';
export const DAILY_SECTION_HINT = '配合 B 站每日工具推荐系列持续更新';
export const ESSENTIAL_SECTION_TITLE = '核心必备';
export const ESSENTIAL_SECTION_HINT = '经典好用 · 开荒与查资料必开';

const unlistedToolIds = new Set(['tool-trade', 'tool-atlas', 'tool-leveling']);

export type ScopeFilter = 'all' | Exclude<ServerScope, 'unknown'>;
export type TopicFilter = 'all' | SiteTopic;

export const languageOptions = {
  any: '全部语言',
  hans: '含简体',
  hant: '含繁体',
  chinese: '含中文（简或繁）',
  en: '含英文',
} as const;
export type LanguageFilter = keyof typeof languageOptions;
const supportedLanguages: Record<SiteLanguage, string[]> = {
  'zh-Hans': ['hans'],
  'zh-Hant': ['hant'],
  en: ['en'],
  'zh-Hans-Hant': ['hans', 'hant'],
  'zh-Hant-en': ['hant', 'en'],
  'zh-Hans-en': ['hans', 'en'],
  all: ['hans', 'hant', 'en'],
};
export const badgeFilters = [
  { key: 'requiresDownload', label: '下载', yes: '需下载', no: '无下载标记' },
  { key: 'hasPaidFeatures', label: '付费', yes: '含付费功能', no: '无付费标记' },
  { key: 'needsProxy', label: '大陆访问', yes: '标有直连限制', no: '未标直连限制' },
] as const;
export type BadgeKey = (typeof badgeFilters)[number]['key'];
export type BadgeFilter = 'any' | 'yes' | 'no';
export interface DirectoryFilters extends Record<BadgeKey, BadgeFilter> {
  language: LanguageFilter;
  search: string;
  scope: ScopeFilter;
  group: TopicGroup | 'all';
  topic: TopicFilter;
}

export const defaultFilters: DirectoryFilters = {
  search: '',
  scope: 'all',
  group: 'all',
  topic: 'all',
  language: 'any',
  requiresDownload: 'any',
  hasPaidFeatures: 'any',
  needsProxy: 'any',
};

export interface DirectorySection {
  id: 'favorites' | 'daily-picks' | 'essentials' | 'websites' | 'tools';
  title: string;
  number: string;
  countLabel?: string;
  hint?: string;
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
  options: { sortByRating?: boolean; groupDefault?: boolean; dailyPicksLabel?: string } = {},
): DirectorySection[] {
  const { groupDefault = true, dailyPicksLabel } = options;
  const publicSites = catalog.filter(isPublicCatalogSite);
  const allWebsites: Website[] = [...publicSites, ...personalWebsites];
  if (options.sortByRating) {
    return [
      {
        id: 'websites',
        title: '按评分排序',
        number: '01',
        sites: allWebsites.sort(
          (a, b) => (ratingScore(b.rating) ?? 0) - (ratingScore(a.rating) ?? 0),
        ),
        empty: '暂无网站。',
      },
    ];
  }
  const favorites = favoriteIds.flatMap((id) => {
    const found = allWebsites.find((site) => site.id === id);
    return found ? [found] : [];
  });
  const totalDailyCount = publicSites.filter(
    (site) => site.section === 'websites' && site.homeGroup === 'daily',
  ).length;
  const dailyWebsites = groupDefault
    ? publicSites.filter(
        (site) =>
          site.section === 'websites' &&
          site.homeGroup === 'daily' &&
          !favoriteIds.includes(site.id),
      )
    : [];
  const essentialWebsites = groupDefault
    ? publicSites.filter(
        (site) =>
          site.section === 'websites' &&
          site.homeGroup === 'essential' &&
          !favoriteIds.includes(site.id),
      )
    : [];
  const commonWebsites = publicSites.filter(
    (site) =>
      site.section === 'websites' &&
      !(groupDefault && (site.homeGroup === 'daily' || site.homeGroup === 'essential')),
  );
  const toolWebsites = publicSites.filter(
    (site) => site.section === 'tools' && !favoriteIds.includes(site.id),
  );
  const sections: DirectorySection[] = [
    {
      id: 'favorites',
      title: '最爱的网站',
      number: '01',
      hint: '收藏仅保存在当前浏览器',
      sites: favorites,
      empty: '点击卡片上的星标，将网站放在这里。',
    },
  ];
  let sectionNumber = 2;
  const nextNumber = () => String(sectionNumber++).padStart(2, '0');
  if (dailyWebsites.length) {
    const progress = dailyPicksLabel?.trim() || `${totalDailyCount}/10`;
    sections.push({
      id: 'daily-picks',
      title: `${DAILY_SECTION_TITLE}(${progress})`,
      number: nextNumber(),
      countLabel: '',
      hint: DAILY_SECTION_HINT,
      sites: dailyWebsites,
      empty: '暂无每日推荐。',
    });
  }
  if (essentialWebsites.length) {
    sections.push({
      id: 'essentials',
      title: ESSENTIAL_SECTION_TITLE,
      number: nextNumber(),
      hint: ESSENTIAL_SECTION_HINT,
      sites: essentialWebsites,
      empty: '暂无核心必备网站。',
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
    filters.group &&
    filters.group !== 'all' &&
    (site.custom || primaryPurposeFor(site) !== filters.group) &&
    !site.topics?.some((topic) => topicGroupFor(topic) === filters.group)
  )
    return false;
  if (
    filters.topic !== 'all' &&
    !(site.custom && !site.topics?.length) &&
    !site.topics?.includes(filters.topic)
  ) {
    return false;
  }
  if (filters.language && filters.language !== 'any') {
    const languages = supportedLanguages[site.language] ?? [];
    const required = filters.language === 'chinese' ? ['hans', 'hant'] : [filters.language];
    if (!required.some((language) => languages.includes(language))) return false;
  }
  for (const { key } of badgeFilters) {
    if (filters[key] === 'yes' && !site[key]) return false;
    if (filters[key] === 'no' && site[key]) return false;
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
