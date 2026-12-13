import {
  languageLabels,
  serverScopes,
  type CardSize,
  type ServerScope,
  type SiteLanguage,
  type SiteTopic,
  type Website,
} from './types.ts';
import { isSiteTopic, migrateTopics, siteTopics } from './topics.ts';

export { isSiteTopic };

export const STORAGE_KEY = 'poe2.page.navigation.v1';
export const navigationLimits = { websites: 200, favorites: 300 } as const;

export interface NavigationPreferences {
  version: 1;
  size: CardSize;
  favorites: string[];
  websites: Website[];
  showBanRisk?: boolean;
  banRiskWarningDismissed?: boolean;
}

export interface WebsiteInput {
  title: string;
  url: string;
  description: string;
  language: SiteLanguage;
  serverScope?: ServerScope;
  topics?: SiteTopic[];
}

export const emptyPreferences = (): NavigationPreferences => ({
  version: 1,
  size: 'medium',
  favorites: [],
  websites: [],
});

export function isServerScope(value: unknown): value is ServerScope {
  return serverScopes.some((s) => s === value);
}

/** Validate public http/https URLs without credentials or private/loopback targets. */
export function publicWebsiteUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const input = value.trim();
  if (!input || /[\u0000-\u0020\u007f]/u.test(input)) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[')) {
    const prefix = Number.parseInt(host.slice(1).split(':')[0], 16);
    if (!(prefix >= 0x2000 && prefix <= 0x3fff) || host.startsWith('[2001:db8:')) return null;
  } else if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
    )
      return null;
  } else {
    if (
      !host.includes('.') ||
      host.length > 253 ||
      /(?:^|\.)(localhost|local|internal|lan|home|invalid|test)$/.test(host) ||
      host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    )
      return null;
  }
  url.hostname = host;
  return url.href;
}

export function normalizeWebsite(input: WebsiteInput): WebsiteInput {
  const title = input.title.trim();
  const description = (input.description ?? '').trim();
  if (!title || title.length > 60 || /[\u0000-\u001f\u007f]/u.test(title)) {
    throw new Error('网站名称请填写 1–60 个字。');
  }
  if (description.length > 160 || /[\u0000-\u001f\u007f]/u.test(description)) {
    throw new Error('简介不能超过 160 个字。');
  }
  if (!Object.hasOwn(languageLabels, input.language)) {
    throw new Error('请选择网站语言。');
  }
  if (input.serverScope !== undefined && !isServerScope(input.serverScope)) {
    throw new Error('请选择有效的适用区服。');
  }
  if (
    input.topics !== undefined &&
    (!Array.isArray(input.topics) ||
      input.topics.length > siteTopics.length ||
      !input.topics.every(isSiteTopic))
  ) {
    throw new Error('请选择有效的网站用途。');
  }
  const rawUrl = input.url.trim();
  const url = publicWebsiteUrl(/^[a-z][a-z\d+.-]*:/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
  if (!url) {
    throw new Error('请使用公开网站的 http 或 https 网址，不要包含账号密码。');
  }
  const normalized: WebsiteInput = {
    title,
    url,
    description,
    language: input.language,
    ...(input.serverScope !== undefined ? { serverScope: input.serverScope } : {}),
    ...(input.topics !== undefined ? { topics: [...new Set(input.topics)] } : {}),
  };
  if (new TextEncoder().encode(JSON.stringify(normalized)).length > 4096) {
    throw new Error('网站资料过长，请缩短网址或简介。');
  }
  return normalized;
}

export function readPreferences(raw: string | null): NavigationPreferences {
  if (!raw) return emptyPreferences();
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1) {
    throw new Error('无法识别当前浏览器的网站存档。');
  }
  const record = data as Record<string, unknown>;
  const websites: Website[] = [];
  if (Array.isArray(record.websites)) {
    for (const value of record.websites.slice(0, navigationLimits.websites)) {
      if (
        !value ||
        typeof value !== 'object' ||
        typeof (value as Record<string, unknown>).id !== 'string' ||
        !((value as Record<string, unknown>).id as string).startsWith('custom:')
      ) {
        continue;
      }
      const item = value as Record<string, unknown>;
      try {
        const input = normalizeWebsite({
          title: String(item.title ?? ''),
          url: String(item.url ?? ''),
          description: String(item.description ?? ''),
          language: item.language as SiteLanguage,
          serverScope: item.serverScope as ServerScope | undefined,
          // Archives saved before the topic redo keep retired ids; map them to current ones.
          topics: (Array.isArray(item.topics)
            ? (migrateTopics(item.topics) ?? item.topics)
            : item.topics) as SiteTopic[] | undefined,
        });
        if (websites.some((site) => site.id === item.id || site.url === input.url)) continue;
        websites.push({
          ...input,
          id: item.id as string,
          category: '我的网站',
          mark: input.title.slice(0, 2),
          custom: true,
          submissionPending: item.submissionPending === true,
        });
      } catch {
        // Ignore invalid stored entries safely
      }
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
    ...(record.showBanRisk === true ? { showBanRisk: true } : {}),
    ...(record.banRiskWarningDismissed === true ? { banRiskWarningDismissed: true } : {}),
  };
}

/** Preserve unreadable archive before overwriting on an intentional user edit. */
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
