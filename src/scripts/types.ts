import type { EditorialRating } from './rating.ts';
export const navigationLanguages = [
  'zh-Hans',
  'zh-Hant',
  'en',
  'zh-Hans-Hant',
  'zh-Hant-en',
  'zh-Hans-en',
  'all',
] as const;
export type SiteLanguage = (typeof navigationLanguages)[number];

export const languageLabels: Record<SiteLanguage, string> = {
  'zh-Hans': '简',
  'zh-Hant': '繁',
  en: 'En',
  'zh-Hans-Hant': '简繁',
  'zh-Hant-en': '繁En',
  'zh-Hans-en': '简En',
  all: '多语',
};

export const languageHints: Record<SiteLanguage, string> = {
  'zh-Hans': '支持语言：简体中文',
  'zh-Hant': '支持语言：繁体中文',
  en: '支持语言：英文',
  'zh-Hans-Hant': '支持语言：简体中文、繁体中文',
  'zh-Hant-en': '支持语言：繁体中文、英文',
  'zh-Hans-en': '支持语言：简体中文、英文',
  all: '支持语言：简体中文、繁体中文、英文',
};

export const BADGE_HINTS = {
  proxy: '中国大陆可能无法直连，需科学上网',
  download: '需下载第三方软件或本地工具，本站不对安全性负责，请自行甄别',
  paid: '该网站包含付费解锁功能，付费前请自行甄别',
} as const;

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
  'price-check',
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
  'price-check': '查价器',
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
  rating?: EditorialRating;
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
  requiresDownload?: boolean;
  hasPaidFeatures?: boolean;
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
  rating?: EditorialRating;
  authorLabel?: string;
  features?: string[];
  serverScope?: ServerScope;
  topics?: SiteTopic[];
  homeGroup?: HomeGroup;
  needsProxy?: boolean;
  requiresDownload?: boolean;
  hasPaidFeatures?: boolean;
  custom?: boolean;
  submissionPending?: boolean;
}

export interface SitePublicConfig {
  contactEmail: string;
  bilibiliLabel: string;
  bilibiliUrl: string;
  douyinLabel: string;
  douyinId: string;
  douyinUrl: string;
  githubUrl: string;
  monitoring: {
    webAnalyticsUrl: string;
    workerObservabilityUrl: string;
  };
}
