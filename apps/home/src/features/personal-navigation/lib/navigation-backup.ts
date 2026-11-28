import { isCatalogSiteId } from '../../../../shared/navigation-catalog.ts';
import { publicWebsiteUrl } from '../../../../shared/navigation-validation.ts';
import {
  navigationLimits,
  normalizeWebsite,
  type NavigationPreferences,
  type WebsiteInput,
} from './navigation.ts';
import { type CardSize, type Website } from '../../../types/navigation.ts';

export const navigationBackupMaxBytes = 2 * 1024 * 1024;
const backupFormat = 'poe2.page.navigation';
type BackupWebsite = WebsiteInput & { id: string };

export interface NavigationBackup {
  format: typeof backupFormat;
  version: 1;
  exportedAt: string;
  preferences: {
    size: CardSize;
    favorites: string[];
    websites: BackupWebsite[];
  };
}

export interface NavigationImportSummary {
  addedWebsites: number;
  mergedWebsites: number;
  addedFavorites: number;
  unavailableFavorites: number;
}

function record(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('备份格式不正确，请选择“我的导航”导出的 JSON 文件。');
  if (Object.keys(value).some((key) => !allowed.includes(key)))
    throw new Error('备份包含不支持的字段，请选择“我的导航”导出的文件。');
  return value as Record<string, unknown>;
}

function isPersonalId(value: unknown): value is string {
  return typeof value === 'string' && /^custom:[a-zA-Z0-9_-]{1,90}$/.test(value);
}

/** A backup is deliberately narrower than storage: no admin data or public catalog snapshot. */
export function parseNavigationBackup(raw: string): NavigationBackup {
  if (new TextEncoder().encode(raw).length > navigationBackupMaxBytes)
    throw new Error('备份文件不能超过 2 MB。');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('无法读取 JSON，请选择完整的导航备份文件。');
  }
  const data = record(parsed, ['format', 'version', 'exportedAt', 'preferences']);
  if (data.format !== backupFormat || data.version !== 1)
    throw new Error('不是受支持的个人导航备份，不能导入公共目录或其他存档。');
  if (
    typeof data.exportedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data.exportedAt) ||
    !Number.isFinite(Date.parse(data.exportedAt)) ||
    new Date(data.exportedAt).toISOString() !== data.exportedAt
  )
    throw new Error('备份的导出时间无效。');
  const preferences = record(data.preferences, ['size', 'favorites', 'websites']);
  if (
    typeof preferences.size !== 'string' ||
    !['small', 'medium', 'large'].includes(preferences.size)
  )
    throw new Error('备份的卡片大小无效。');
  if (
    !Array.isArray(preferences.websites) ||
    preferences.websites.length > navigationLimits.websites
  )
    throw new Error(`备份最多包含 ${navigationLimits.websites} 个个人网站。`);
  if (
    !Array.isArray(preferences.favorites) ||
    preferences.favorites.length > navigationLimits.favorites
  )
    throw new Error(`备份最多包含 ${navigationLimits.favorites} 个收藏。`);
  const ids = new Set<string>();
  const websites = preferences.websites.map((value): BackupWebsite => {
    const site = record(value, [
      'id',
      'title',
      'url',
      'description',
      'language',
      'serverScope',
      'topics',
      'submissionPending',
    ]);
    if (!isPersonalId(site.id) || ids.has(site.id))
      throw new Error('备份中的个人网站编号无效或重复。');
    if (
      typeof site.title !== 'string' ||
      typeof site.url !== 'string' ||
      typeof site.description !== 'string' ||
      typeof site.language !== 'string' ||
      (site.submissionPending !== undefined && typeof site.submissionPending !== 'boolean')
    )
      throw new Error('备份中的网站资料格式不正确。');
    // Import accepts only already-public absolute links, not inferred protocols or local routes.
    if (!publicWebsiteUrl(site.url)) throw new Error('备份中含有无效或非公开网站的网址。');
    const normalized = normalizeWebsite(site as unknown as WebsiteInput);
    ids.add(site.id);
    return { id: site.id, ...normalized };
  });
  const favorites = preferences.favorites.map((value): string => {
    if (!isPersonalId(value) && !isCatalogSiteId(value)) throw new Error('备份中的收藏编号无效。');
    if (isPersonalId(value) && !ids.has(value))
      throw new Error('备份中的个人收藏缺少对应网站，无法完整导入。');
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
          serverScope: site.serverScope,
          topics: site.topics,
        })),
      },
    }),
  );
}

/** Merge into the latest preferences without changing existing site details or display settings. */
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
      if (!isPersonalId(id) || usedIds.has(id))
        throw new Error('无法生成独立的网站编号，请重新导入。');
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
    if (!id.startsWith('custom:') && !catalog.some((site) => site.id === id))
      summary.unavailableFavorites++;
  }
  if (websites.length > navigationLimits.websites)
    throw new Error(`合并后超过 ${navigationLimits.websites} 个个人网站，请先整理现有网站。`);
  if (favorites.length > navigationLimits.favorites)
    throw new Error(`合并后超过 ${navigationLimits.favorites} 个收藏，请先整理现有收藏。`);
  return { preferences: { ...current, websites, favorites }, summary };
}

export function downloadNavigationBackup(preferences: NavigationPreferences): void {
  const backup = createNavigationBackup(preferences);
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `poe2-page-my-navigation-${backup.exportedAt.slice(0, 10)}.json`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
