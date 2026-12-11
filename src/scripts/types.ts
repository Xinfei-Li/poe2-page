import type { EditorialRating } from './rating.ts';
import type { SiteTier } from './tiers.ts';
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

import type { SiteTopic, TopicGroup } from './topics.ts';
export { siteTopics, topicLabels, type SiteTopic } from './topics.ts';

export type CardSize = 'large' | 'medium' | 'small';

export const homeGroups = ['essential'] as const;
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
  tier?: SiteTier;
  authorLabel?: string;
  features?: string[];
  artwork?: 'trade' | 'atlas' | 'leveling' | 'regex';
  serverScope?: ServerScope;
  topics?: SiteTopic[];
  primaryPurpose?: TopicGroup;
  section: 'websites' | 'tools';
  position: number;
  hidden: boolean;
  homeGroup?: HomeGroup;
  needsProxy?: boolean;
  requiresDownload?: boolean;
  hasPaidFeatures?: boolean;
  checkedAt?: string;
}

export interface NavigationData {
  schemaVersion: 1;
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
  tier?: SiteTier;
  authorLabel?: string;
  features?: string[];
  serverScope?: ServerScope;
  topics?: SiteTopic[];
  primaryPurpose?: TopicGroup;
  homeGroup?: HomeGroup;
  needsProxy?: boolean;
  requiresDownload?: boolean;
  hasPaidFeatures?: boolean;
  checkedAt?: string;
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
