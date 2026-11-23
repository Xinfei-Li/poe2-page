import type { SiteTaxonomy } from '../../shared/navigation-taxonomy.ts';

export const languageLabels = { 'zh-Hant': '繁', 'zh-Hans': '简', en: 'En', all: '全' } as const;
export const languageNames = {
  'zh-Hant': '繁体中文',
  'zh-Hans': '简体中文',
  en: 'English',
  all: '多语言',
} as const;
export type SiteLanguage = keyof typeof languageLabels;
export type CardSize = 'large' | 'medium' | 'small';
export interface Website extends SiteTaxonomy {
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
  custom?: boolean;
  submissionPending?: boolean;
}
