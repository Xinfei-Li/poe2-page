import {
  languageLabels,
  navigationLanguages,
  serverScopes,
  siteTopics,
  type CardSize,
  type ServerScope,
  type SiteLanguage,
  type SiteTopic,
  type Website,
} from './types.ts';

export const STORAGE_KEY = 'poe2.page.navigation.v1';
export const navigationLimits = { websites: 200, favorites: 300 } as const;
export const navigationBackupMaxBytes = 2 * 1024 * 1024;
const backupFormat = 'poe2.page.navigation';

export interface NavigationPreferences {
  version: 1;
  size: CardSize;
  favorites: string[];
  websites: Website[];
}

export interface WebsiteInput {
  title: string;
  url: string;
  description: string;
  language: SiteLanguage;
  serverScope?: ServerScope;
  topics?: SiteTopic[];
}

export interface NavigationBackup {
  format: typeof backupFormat;
  version: 1;
  exportedAt: string;
  preferences: {
    size: CardSize;
    favorites: string[];
    websites: Array<WebsiteInput & { id: string }>;
  };
}

export interface NavigationImportSummary {
  addedWebsites: number;
  mergedWebsites: number;
  addedFavorites: number;
  unavailableFavorites: number;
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

export function isSiteTopic(value: unknown): value is SiteTopic {
  return siteTopics.some((t) => t === value);
}

export function isCatalogSiteId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (/^[a-z0-9][a-z0-9-]{0,63}$/.test(value) ||
      /^site:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value))
  );
}

export function isPersonalId(value: unknown): value is string {
  return typeof value === 'string' && /^custom:[a-zA-Z0-9_-]{1,90}$/.test(value);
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
          topics: item.topics as SiteTopic[] | undefined,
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

function strictRecord(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('备份格式不正确，请选择“我的导航”导出的 JSON 文件。');
  }
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error('备份包含不支持的字段，请选择“我的导航”导出的文件。');
  }
  return value as Record<string, unknown>;
}

export function parseNavigationBackup(raw: string): NavigationBackup {
  if (new TextEncoder().encode(raw).length > navigationBackupMaxBytes) {
    throw new Error('备份文件不能超过 2 MB。');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('无法读取 JSON，请选择完整的导航备份文件。');
  }
  const data = strictRecord(parsed, ['format', 'version', 'exportedAt', 'preferences']);
  if (data.format !== backupFormat || data.version !== 1) {
    throw new Error('不是受支持的个人导航备份。');
  }
  if (
    typeof data.exportedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data.exportedAt) ||
    !Number.isFinite(Date.parse(data.exportedAt)) ||
    new Date(data.exportedAt).toISOString() !== data.exportedAt
  ) {
    throw new Error('备份的导出时间无效。');
  }
  const preferences = strictRecord(data.preferences, ['size', 'favorites', 'websites']);
  if (!['small', 'medium', 'large'].includes(String(preferences.size))) {
    throw new Error('备份的卡片大小无效。');
  }
  if (
    !Array.isArray(preferences.websites) ||
    preferences.websites.length > navigationLimits.websites
  ) {
    throw new Error(`备份最多包含 ${navigationLimits.websites} 个个人网站。`);
  }
  if (
    !Array.isArray(preferences.favorites) ||
    preferences.favorites.length > navigationLimits.favorites
  ) {
    throw new Error(`备份最多包含 ${navigationLimits.favorites} 个收藏。`);
  }
  const ids = new Set<string>();
  const websites = preferences.websites.map((value) => {
    const site = strictRecord(value, [
      'id',
      'title',
      'url',
      'description',
      'language',
      'serverScope',
      'topics',
      'submissionPending',
    ]);
    if (!isPersonalId(site.id) || ids.has(site.id)) {
      throw new Error('备份中的个人网站编号无效或重复。');
    }
    if (
      typeof site.title !== 'string' ||
      typeof site.url !== 'string' ||
      typeof site.description !== 'string' ||
      typeof site.language !== 'string' ||
      !navigationLanguages.some((l) => l === site.language) ||
      (site.submissionPending !== undefined && typeof site.submissionPending !== 'boolean')
    ) {
      throw new Error('备份中的网站资料格式不正确。');
    }
    if (!publicWebsiteUrl(site.url)) {
      throw new Error('备份中含有无效或非公开网站的网址。');
    }
    const normalized = normalizeWebsite(site as unknown as WebsiteInput);
    ids.add(site.id);
    return { id: site.id, ...normalized };
  });
  const favorites = preferences.favorites.map((value): string => {
    if (!isPersonalId(value) && !isCatalogSiteId(value)) {
      throw new Error('备份中的收藏编号无效。');
    }
    if (isPersonalId(value) && !ids.has(value)) {
      throw new Error('备份中的个人收藏缺少对应网站，无法完整导入。');
    }
    return value;
  });
  return {
    format: backupFormat,
    version: 1,
    exportedAt: data.exportedAt,
    preferences: {
      size: preferences.size as CardSize,
      favorites: [...new Set(favorites)],
      websites,
    },
  };
}

export function createNavigationBackup(
  preferences: NavigationPreferences,
  exportedAt = new Date().toISOString(),
): NavigationBackup {
  return parseNavigationBackup(
    JSON.stringify({
      format: backupFormat,
      version: 1,
      exportedAt,
      preferences: {
        size: preferences.size,
        favorites: preferences.favorites.filter(
          (id) => !id.startsWith('custom:') || preferences.websites.some((site) => site.id === id),
        ),
        websites: preferences.websites.map((site) => ({
          id: site.id,
          title: site.title,
          url: site.url,
          description: site.description,
          language: site.language,
          ...(site.serverScope !== undefined ? { serverScope: site.serverScope } : {}),
          ...(site.topics !== undefined ? { topics: site.topics } : {}),
        })),
      },
    }),
  );
}

export function mergeNavigationBackup(
  current: NavigationPreferences,
  backup: NavigationBackup,
  catalog: Website[],
  createId: () => string = () => `custom:${crypto.randomUUID()}`,
): { preferences: NavigationPreferences; summary: NavigationImportSummary } {
  const validated = parseNavigationBackup(JSON.stringify(backup));
  const websites = [...current.websites];
  const favorites = [...current.favorites];
  const usedIds = new Set([...catalog, ...websites].map((site) => site.id));
  for (const id of favorites) usedIds.add(id);
  const byUrl = new Map<string, string>();
  for (const site of [...catalog, ...websites]) {
    const url = publicWebsiteUrl(site.url);
    if (url) byUrl.set(url, site.id);
  }
  const importedIds = new Map<string, string>();
  const summary: NavigationImportSummary = {
    addedWebsites: 0,
    mergedWebsites: 0,
    addedFavorites: 0,
    unavailableFavorites: 0,
  };
  for (const site of validated.preferences.websites) {
    const existing = byUrl.get(site.url);
    if (existing) {
      importedIds.set(site.id, existing);
      summary.mergedWebsites++;
      continue;
    }
    let id = site.id;
    if (usedIds.has(id)) {
      id = createId();
    }
    websites.push({
      ...site,
      id,
      mark: site.title.slice(0, 2),
      category: '我的网站',
      custom: true,
      submissionPending: false,
    });
    usedIds.add(id);
    byUrl.set(site.url, id);
    importedIds.set(site.id, id);
    summary.addedWebsites++;
  }
  for (const sourceId of validated.preferences.favorites) {
    const id = importedIds.get(sourceId) ?? sourceId;
    if (favorites.includes(id)) continue;
    favorites.push(id);
    summary.addedFavorites++;
    if (!id.startsWith('custom:') && !catalog.some((site) => site.id === id)) {
      summary.unavailableFavorites++;
    }
  }
  if (websites.length > navigationLimits.websites) {
    throw new Error(`合并后超过 ${navigationLimits.websites} 个个人网站，请先整理现有网站。`);
  }
  if (favorites.length > navigationLimits.favorites) {
    throw new Error(`合并后超过 ${navigationLimits.favorites} 个收藏，请先整理现有收藏。`);
  }
  return { preferences: { ...current, websites, favorites }, summary };
}
