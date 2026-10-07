import { publicWebsiteUrl, submissionInput } from '../../shared/navigation-validation.ts';
import {
  isServerScope,
  isSiteTopic,
  siteTopics,
  type SiteTaxonomy,
} from '../../shared/navigation-taxonomy.ts';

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
export type WebsiteInput = Pick<Website, 'title' | 'url' | 'description' | 'language'> &
  SiteTaxonomy;
export const navigationLimits = { websites: 200, favorites: 300 } as const;
export interface NavigationPreferences {
  version: 1;
  size: CardSize;
  favorites: string[];
  websites: Website[];
}
export const STORAGE_KEY = 'poe2.page.navigation.v1';
export const emptyPreferences = (): NavigationPreferences => ({
  version: 1,
  size: 'medium',
  favorites: [],
  websites: [],
});

export function normalizeWebsite(input: WebsiteInput): WebsiteInput {
  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || title.length > 60) throw new Error('网站名称请填写 1–60 个字。');
  if (description.length > 160) throw new Error('简介不能超过 160 个字。');
  if (!Object.hasOwn(languageLabels, input.language)) throw new Error('请选择网站语言。');
  if (input.serverScope !== undefined && !isServerScope(input.serverScope))
    throw new Error('请选择有效的适用区服。');
  if (
    input.topics !== undefined &&
    (!Array.isArray(input.topics) ||
      input.topics.length > siteTopics.length ||
      !input.topics.every(isSiteTopic))
  )
    throw new Error('请选择有效的网站用途。');
  const url = publicWebsiteUrl(
    /^[a-z][a-z\d+.-]*:/i.test(input.url.trim()) ? input.url.trim() : `https://${input.url.trim()}`,
  );
  if (!url) throw new Error('请使用公开网站的 http 或 https 网址，不要包含账号密码。');
  const normalized = submissionInput({ title, description, url, language: input.language });
  if (!normalized) throw new Error('网站名称或简介包含不支持的字符。');
  if (new TextEncoder().encode(JSON.stringify(normalized)).length > 4096)
    throw new Error('网站资料过长，请缩短网址或简介。');
  return {
    ...normalized,
    ...(input.serverScope !== undefined ? { serverScope: input.serverScope } : {}),
    ...(input.topics !== undefined ? { topics: [...new Set(input.topics)] } : {}),
  };
}

export function readPreferences(raw: string | null): NavigationPreferences {
  if (!raw) return emptyPreferences();
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1)
    throw new Error('无法识别当前浏览器的网站存档。');
  const record = data as Record<string, unknown>;
  const websites: Website[] = [];
  if (Array.isArray(record.websites))
    for (const value of record.websites.slice(0, navigationLimits.websites)) {
      if (
        !value ||
        typeof value !== 'object' ||
        typeof value.id !== 'string' ||
        !value.id.startsWith('custom:')
      )
        continue;
      try {
        const input = normalizeWebsite(value);
        if (websites.some((site) => site.id === value.id || site.url === input.url)) continue;
        websites.push({
          ...input,
          id: value.id,
          category: '我的网站',
          mark: input.title.slice(0, 2),
          custom: true,
          submissionPending: value.submissionPending === true,
        });
      } catch {
        /* Invalid stored URLs must never become clickable links. */
      }
    }
  return {
    version: 1,
    size: ['large', 'medium', 'small'].includes(String(record.size))
      ? (record.size as CardSize)
      : 'medium',
    favorites: Array.isArray(record.favorites)
      ? [...new Set(record.favorites.filter((id): id is string => typeof id === 'string'))].slice(
          0,
          navigationLimits.favorites,
        )
      : [],
    websites,
  };
}

export function siteDomain(url: string): string {
  return url.startsWith('/') ? 'poe2.page' : new URL(url).hostname.replace(/^www\./, '');
}

/** Preserve an unreadable archive before an intentional user edit replaces it. */
export function persistPreferences(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  next: NavigationPreferences,
): void {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw !== null) {
    try {
      readPreferences(raw);
    } catch {
      storage.setItem(`${STORAGE_KEY}.recovery.${Date.now()}`, raw);
    }
  }
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
}
