import { topicGroups, topicGroupFor, type TopicGroup } from './topics.ts';
import { primaryPurposeFor } from './purposes.ts';
import { isBanRiskSite } from './ban-risk.ts';
import { sortByTier, tierFor, type DirectoryOrder } from './tiers.ts';
import {
  serverScopeLabels,
  topicLabels,
  type CatalogSite,
  type ServerScope,
  type SiteTopic,
  type SiteLanguage,
  type Website,
} from './types.ts';

export const ESSENTIAL_SECTION_TITLE = '核心必备';
export const ESSENTIAL_SECTION_HINT = '经典好用 · 开荒与查资料必开';

const unlistedToolIds = new Set(['tool-trade', 'tool-atlas', 'tool-leveling']);

export type ScopeFilter = 'all' | Exclude<ServerScope, 'unknown'>;
export type TopicFilter = 'all' | SiteTopic;
export type TierFilter = 'all' | 'editor';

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
  tier: TierFilter;
  showBanRisk?: boolean;
}

export const defaultFilters: DirectoryFilters = {
  search: '',
  scope: 'all',
  group: 'all',
  topic: 'all',
  tier: 'all',
  language: 'any',
  requiresDownload: 'any',
  hasPaidFeatures: 'any',
  needsProxy: 'any',
};

export interface ActiveFilter {
  key: keyof DirectoryFilters;
  label: string;
}

/** Shared by the result state and its individually removable controls. */
export function activeFilters(filters: DirectoryFilters): ActiveFilter[] {
  const selected: ActiveFilter[] = [];
  if (filters.search.trim())
    selected.push({ key: 'search', label: `搜索：${filters.search.trim()}` });
  if (filters.scope !== 'all')
    selected.push({ key: 'scope', label: serverScopeLabels[filters.scope] });
  if (filters.tier === 'editor') selected.push({ key: 'tier', label: '站长推荐' });
  const group = topicGroups.find((group) => group.key === filters.group);
  if (group) selected.push({ key: 'group', label: group.label });
  if (filters.topic !== 'all') selected.push({ key: 'topic', label: topicLabels[filters.topic] });
  if (filters.language !== 'any')
    selected.push({ key: 'language', label: languageOptions[filters.language] });
  for (const { key, yes, no } of badgeFilters) {
    if (filters[key] !== 'any') selected.push({ key, label: filters[key] === 'yes' ? yes : no });
  }
  return selected;
}

export function clearFilter(filters: DirectoryFilters, key: keyof DirectoryFilters): void {
  Object.assign(filters, { [key]: defaultFilters[key] });
  // A subtopic always belongs to the selected group.
  if (key === 'group') filters.topic = 'all';
}

export interface DirectorySection {
  id: 'favorites' | 'essentials' | 'websites' | 'tools';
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
  options: { order?: DirectoryOrder; groupDefault?: boolean; showBanRisk?: boolean } = {},
): DirectorySection[] {
  const { groupDefault = true, order = 'tier' } = options;
  const visible = (site: Website) => options.showBanRisk === true || !isBanRiskSite(site);
  const listed = catalog.filter((site) => isPublicCatalogSite(site) && visible(site));
  const personal = personalWebsites.filter(visible);
  // Default order is by tier within every section; favorites always keep the user's order.
  const publicSites = order === 'tier' ? sortByTier(listed) : listed;
  const allWebsites: Website[] = [...publicSites, ...personal];
  const favorites = favoriteIds.flatMap((id) => {
    const found = allWebsites.find((site) => site.id === id);
    return found ? [found] : [];
  });
  const essentialWebsites = groupDefault
    ? publicSites.filter(
        (site) =>
          site.section === 'websites' &&
          site.homeGroup === 'essential' &&
          !isBanRiskSite(site) &&
          !favoriteIds.includes(site.id),
      )
    : [];
  const commonWebsites = publicSites.filter(
    (site) =>
      isBanRiskSite(site) ||
      (site.section === 'websites' && !(groupDefault && site.homeGroup === 'essential')),
  );
  const toolWebsites = publicSites.filter(
    (site) => site.section === 'tools' && !isBanRiskSite(site) && !favoriteIds.includes(site.id),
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
      ...personal.filter((site) => !favoriteIds.includes(site.id)),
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
  if (isBanRiskSite(site) && filters.showBanRisk !== true) return false;
  // Personal links have no editorial recommendation. Older filter objects omit tier.
  if (
    filters.tier === 'editor' &&
    (site.custom || isBanRiskSite(site) || tierFor(site) !== 'editor')
  )
    return false;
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
