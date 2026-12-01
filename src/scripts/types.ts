export const navigationLanguages = ['zh-Hant', 'zh-Hans', 'en', 'all'] as const;
export type SiteLanguage = (typeof navigationLanguages)[number];

export const languageLabels: Record<SiteLanguage, string> = {
  'zh-Hans': '简',
  'zh-Hant': '繁',
  en: 'EN',
  all: '多语',
};

export const serverScopes = ['global', 'china', 'universal', 'unknown'] as const;
export type ServerScope = (typeof serverScopes)[number];

export const serverScopeLabels: Record<ServerScope, string> = {
  global: '国际服',
  china: '国服',
  universal: '通用',
  unknown: '待核实',
};

export const siteTopics = [
  'campaign',
  'builds',
  'database',
  'documents',
  'economy',
  'filters',
  'hideout',
  'community',
  'official',
  'tools',
  'cosmetics',
] as const;
export type SiteTopic = (typeof siteTopics)[number];

export const topicLabels: Record<SiteTopic, string> = {
  campaign: '剧情攻略',
  builds: 'BD 配装',
  database: '资料查询',
  documents: '攻略文档',
  economy: '交易物价',
  filters: '物品过滤',
  hideout: '藏身处',
  community: '论坛社区',
  official: '官方资讯',
  tools: '实用工具',
  cosmetics: '外观折扣',
};

export type CardSize = 'large' | 'medium' | 'small';

export const homeGroups = ['daily', 'essential'] as const;
export type HomeGroup = (typeof homeGroups)[number];

export interface CatalogCategory {
  id: string;
  name: string;
  order: number;
}

export interface CatalogSite {
  id: string;
  title: string;
  url: string;
  description: string;
  language: SiteLanguage;
  category: string;
  mark: string;
  authorLabel?: string;
  features?: string[];
  artwork?: 'trade' | 'atlas' | 'leveling' | 'regex';
  serverScope?: ServerScope;
  topics?: SiteTopic[];
  section: 'websites' | 'tools';
  position: number;
  hidden: boolean;
  homeGroup?: HomeGroup;
  needsProxy?: boolean;
}

export interface NavigationData {
  schemaVersion: 1;
  dailyPicksLabel?: string;
  categories: CatalogCategory[];
  sites: CatalogSite[];
}

export interface Website {
  id: string;
  title: string;
  url: string;
  description: string;
  language: SiteLanguage;
  category: string;
  mark: string;
  authorLabel?: string;
  features?: string[];
  serverScope?: ServerScope;
  topics?: SiteTopic[];
  homeGroup?: HomeGroup;
  needsProxy?: boolean;
  custom?: boolean;
  submissionPending?: boolean;
}

export const CONTACT_CATEGORIES = [
  { id: 'bug', label: '报告 Bug' },
  { id: 'share-site', label: '我有一个好网站要分享' },
  { id: 'broken-link', label: '站点失效 / 纠错' },
  { id: 'suggestion', label: '功能建议' },
  { id: 'other', label: '其他留言' },
] as const;

export type ContactCategory = (typeof CONTACT_CATEGORIES)[number]['id'];

export interface ContactPayload {
  category: ContactCategory;
  message: string;
  websiteName?: string;
  websiteUrl?: string;
  replyEmail?: string;
  turnstileToken: string;
  honeypot?: string;
}

export interface SitePublicConfig {
  contactEmail: string;
  bilibiliLabel: string;
  bilibiliUrl: string;
  githubUrl: string;
  turnstileSiteKey: string;
  monitoring: {
    webAnalyticsUrl: string;
    workerObservabilityUrl: string;
  };
}
