import { legacyRatingKeys, validLevel, type EditorialRating } from '../scripts/rating.ts';
import {
  isLegacyPrimaryPurpose,
  isPrimaryPurpose,
  migratePrimaryPurpose,
} from '../scripts/purposes.ts';
import type { TopicGroup } from '../scripts/topics.ts';
export const NAVIGATION_SCHEMA_VERSION = 1 as const;
export const NAVIGATION_STORAGE_KEY = 'poe2.page.navigation.v1' as const;
export const NAVIGATION_BACKUP_FORMAT = 'poe2.page.navigation' as const;
export const MAX_CATALOG_SITES = 500;

export const navigationLanguages = [
  'zh-Hans',
  'zh-Hant',
  'en',
  'zh-Hans-Hant',
  'zh-Hant-en',
  'zh-Hans-en',
  'all',
] as const;
export type NavigationLanguage = (typeof navigationLanguages)[number];

export const serverScopes = ['global', 'china', 'universal', 'unknown'] as const;
export type ServerScope = (typeof serverScopes)[number];

export const serverScopeLabels: Record<ServerScope, string> = {
  global: '国际服',
  china: '国服',
  universal: '通用',
  unknown: '待核实',
};

import { isSiteTopic, migrateTopics, type SiteTopic } from '../scripts/topics.ts';
import { isSiteTier, type SiteTier } from '../scripts/tiers.ts';
export { siteTopics, topicLabels, type SiteTopic } from '../scripts/topics.ts';

export const navigationArtworks = ['trade', 'atlas', 'leveling', 'regex'] as const;
export type NavigationArtwork = (typeof navigationArtworks)[number];

export const navigationSections = ['websites', 'tools'] as const;
export type NavigationSection = (typeof navigationSections)[number];

export const homeGroups = ['essential'] as const;
export type HomeGroup = (typeof homeGroups)[number];

/** Matches Sveltia CMS config (`public/admin/config.yml`) and UI (`src/scripts/types.ts`). */
export interface NavigationCategory {
  id: string;
  name: string;
  order: number;
}

export interface NavigationSite {
  id: string;
  title: string;
  url: string;
  description: string;
  language: NavigationLanguage;
  category: string;
  mark: string;
  rating?: EditorialRating;
  /** 推荐档位：editor=站长推荐，first=首选，good=好用（缺省），backup=备选。 */
  tier?: SiteTier;
  authorLabel?: string;
  features?: string[];
  artwork?: NavigationArtwork;
  serverScope?: ServerScope;
  topics?: SiteTopic[];
  primaryPurpose?: TopicGroup;
  section: NavigationSection;
  position: number;
  hidden: boolean;
  /** 首页默认视图（未筛选时）分组：essential=核心必备，留空=常用网站。 */
  homeGroup?: HomeGroup;
  /** 中国大陆通常无法直连，卡片右上角显示小飞机图标。 */
  needsProxy?: boolean;
  /** 需下载第三方软件或客户端，卡片右上角显示向下箭头图标。 */
  requiresDownload?: boolean;
  /** 网站包含付费解锁功能，卡片右上角显示钱币图标。 */
  hasPaidFeatures?: boolean;
  /** 站长最后人工核验该条目的日期（YYYY-MM-DD），暂不在页面显示。 */
  checkedAt?: string;
}

export interface NavigationDocument {
  schemaVersion: typeof NAVIGATION_SCHEMA_VERSION;
  categories: NavigationCategory[];
  sites: NavigationSite[];
}

export interface D1NavigationOverrideRow {
  id: string;
  data_json: string | null;
  deleted: number;
}

export const defaultNavigationCategories: NavigationCategory[] = [
  { id: 'official', name: '官方', order: 0 },
  { id: 'trade', name: '交易', order: 1 },
  { id: 'database', name: '数据库', order: 2 },
  { id: 'wiki', name: '百科', order: 3 },
  { id: 'builds', name: 'BD', order: 4 },
  { id: 'skills', name: '技能', order: 5 },
  { id: 'filters', name: '过滤器', order: 6 },
  { id: 'tools', name: '工具', order: 7 },
  { id: 'online-tools', name: '在线工具', order: 8 },
  { id: 'economy', name: '物价', order: 9 },
  { id: 'price-check', name: '查价', order: 10 },
  { id: 'guides', name: '攻略', order: 11 },
  { id: 'documents', name: '攻略文档', order: 12 },
  { id: 'community', name: '社区', order: 13 },
  { id: 'hideout', name: '藏身处', order: 14 },
  { id: 'discounts', name: '折扣', order: 15 },
];

const unlistedToolIds = new Set(['tool-trade', 'tool-atlas', 'tool-leveling']);

const allowedSiteKeys = new Set([
  'id',
  'title',
  'url',
  'description',
  'language',
  'category',
  'mark',
  'rating',
  'tier',
  'authorLabel',
  'features',
  'artwork',
  'serverScope',
  'topics',
  'primaryPurpose',
  'section',
  'position',
  'hidden',
  'homeGroup',
  'needsProxy',
  'requiresDownload',
  'hasPaidFeatures',
  'checkedAt',
]);

export const forbiddenPrivateKeys = new Set([
  'fingerprint',
  'ip',
  'ip_hash',
  'ipHash',
  'password',
  'submissions',
  'guestbook',
  'sessions',
  'attempts',
  'replyEmail',
  'token',
]);

export function isUnlistedTool(id: string): boolean {
  return unlistedToolIds.has(id);
}

export function isServerScope(value: unknown): value is ServerScope {
  return typeof value === 'string' && (serverScopes as readonly string[]).includes(value);
}

export { isSiteTopic };

export function isNavigationLanguage(value: unknown): value is NavigationLanguage {
  return typeof value === 'string' && (navigationLanguages as readonly string[]).includes(value);
}

export function isCategoryId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(value);
}

export function isNavigationSiteId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (/^[a-z0-9][a-z0-9-]{0,63}$/.test(value) ||
      /^site:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value))
  );
}

/** Validate public http(s) URLs without resolving or contacting user-supplied destinations. */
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

export function catalogWebsiteUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const input = value.trim();
  if (!input.startsWith('/')) {
    const url = publicWebsiteUrl(input);
    return url && url.length <= 2048 ? url : null;
  }
  if (input.startsWith('//') || /[\\\u0000-\u0020\u007f]/u.test(input)) return null;
  try {
    const decoded = decodeURIComponent(input);
    if (decoded.startsWith('//') || /[\\\u0000-\u001f\u007f]/u.test(decoded)) return null;
    const base = 'https://poe2.page';
    const url = new URL(input, base);
    if (url.origin !== base || !url.pathname.startsWith('/') || url.pathname.startsWith('//'))
      return null;
    const path = url.pathname + url.search + url.hash;
    return path.length <= 2048 ? path : null;
  } catch {
    return null;
  }
}

/** A real calendar date written as YYYY-MM-DD. */
export function isCheckedAtDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function cleanText(value: unknown, max: number, allowEmpty = false): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return (!allowEmpty && !trimmed) || trimmed.length > max || /[\u0000-\u001f\u007f]/u.test(value)
    ? null
    : trimmed;
}

export function compareNavigationSites(a: NavigationSite, b: NavigationSite): number {
  return (
    (a.section === b.section ? 0 : a.section === 'websites' ? -1 : 1) ||
    a.position - b.position ||
    a.id.localeCompare(b.id)
  );
}

/** Validate and normalize a site entry with deterministic property ordering for Git diffs. */
export function validateNavigationSite(value: unknown): NavigationSite | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !allowedSiteKeys.has(key))) return null;

  const id = isNavigationSiteId(body.id) ? body.id : null;
  const title = cleanText(body.title, 60);
  const url = catalogWebsiteUrl(body.url);
  const description =
    body.description === undefined || body.description === null
      ? ''
      : cleanText(body.description, 160, true);
  const category = cleanText(body.category, 40);
  const mark = cleanText(body.mark, 8);
  const position = body.position === undefined || body.position === null ? 0 : body.position;
  const hidden = body.hidden === undefined || body.hidden === null ? false : body.hidden;

  if (
    !id ||
    !title ||
    !url ||
    description === null ||
    !isNavigationLanguage(body.language) ||
    !category ||
    !mark ||
    (body.section !== 'websites' && body.section !== 'tools') ||
    !Number.isSafeInteger(position) ||
    (position as number) < 0 ||
    (position as number) > 1_000_000 ||
    typeof hidden !== 'boolean'
  ) {
    return null;
  }

  let rating: EditorialRating | undefined;
  if (body.rating != null) {
    if (typeof body.rating !== 'object' || Array.isArray(body.rating)) return null;
    const raw = body.rating as Record<string, unknown>;
    if (
      Object.keys(raw).some(
        (k) => k !== 'note' && !(legacyRatingKeys as readonly string[]).includes(k),
      )
    )
      return null;
    const note = cleanText(raw.note, 240);
    if (!note) return null;
    rating = { note };
    for (const key of legacyRatingKeys) {
      if (raw[key] == null || raw[key] === '') continue;
      if (!validLevel(raw[key])) return null;
      rating[key] = raw[key];
    }
  }
  let tier: SiteTier | undefined;
  if (body.tier !== undefined && body.tier !== null && body.tier !== '') {
    if (!isSiteTier(body.tier)) return null;
    tier = body.tier;
  }
  let authorLabel: string | undefined;
  if (body.authorLabel !== undefined && body.authorLabel !== null) {
    const cleaned = cleanText(body.authorLabel, 60, true);
    if (cleaned === null) return null;
    if (cleaned) authorLabel = cleaned;
  }

  let features: string[] | undefined;
  if (body.features !== undefined && body.features !== null) {
    if (!Array.isArray(body.features) || body.features.length > 6) return null;
    const cleaned = body.features.map((item) => cleanText(item, 50));
    if (cleaned.some((item) => item === null)) return null;
    if (cleaned.length) features = cleaned as string[];
  }

  let artwork: NavigationArtwork | undefined;
  if (body.artwork !== undefined && body.artwork !== null && body.artwork !== '') {
    if (
      typeof body.artwork !== 'string' ||
      !(navigationArtworks as readonly string[]).includes(body.artwork)
    ) {
      return null;
    }
    artwork = body.artwork as NavigationArtwork;
  }

  let serverScope: ServerScope | undefined;
  if (body.serverScope !== undefined && body.serverScope !== null && body.serverScope !== '') {
    if (!isServerScope(body.serverScope)) return null;
    serverScope = body.serverScope;
  }

  let topics: SiteTopic[] | undefined;
  if (body.topics !== undefined && body.topics !== null) {
    if (
      !Array.isArray(body.topics) ||
      body.topics.length > 6 ||
      new Set(body.topics).size !== body.topics.length
    ) {
      return null;
    }
    // Drafts and D1 overrides saved before the topic redo carry retired ids; they map
    // to their successors (merged ids collapse) instead of failing validation.
    const migrated = migrateTopics(body.topics);
    if (!migrated) return null;
    if (migrated.length) topics = migrated;
  }

  // Old purpose ids from drafts opened before the six-group split migrate instead of failing.
  if (
    body.primaryPurpose !== undefined &&
    !isPrimaryPurpose(body.primaryPurpose) &&
    !isLegacyPrimaryPurpose(body.primaryPurpose)
  )
    return null;
  const primaryPurpose = migratePrimaryPurpose(body.primaryPurpose, topics ?? []);
  let homeGroup: HomeGroup | undefined;
  if (body.homeGroup !== undefined && body.homeGroup !== null && body.homeGroup !== '') {
    if (
      typeof body.homeGroup !== 'string' ||
      !(homeGroups as readonly string[]).includes(body.homeGroup)
    ) {
      return null;
    }
    homeGroup = body.homeGroup as HomeGroup;
  }

  let needsProxy: true | undefined;
  if (body.needsProxy !== undefined && body.needsProxy !== null) {
    if (typeof body.needsProxy !== 'boolean') return null;
    if (body.needsProxy) needsProxy = true;
  }

  let requiresDownload: true | undefined;
  if (body.requiresDownload !== undefined && body.requiresDownload !== null) {
    if (typeof body.requiresDownload !== 'boolean') return null;
    if (body.requiresDownload) requiresDownload = true;
  }

  let hasPaidFeatures: true | undefined;
  if (body.hasPaidFeatures !== undefined && body.hasPaidFeatures !== null) {
    if (typeof body.hasPaidFeatures !== 'boolean') return null;
    if (body.hasPaidFeatures) hasPaidFeatures = true;
  }

  let checkedAt: string | undefined;
  if (body.checkedAt !== undefined && body.checkedAt !== null && body.checkedAt !== '') {
    if (!isCheckedAtDate(body.checkedAt)) return null;
    checkedAt = body.checkedAt;
  }

  return {
    id,
    title,
    url,
    description,
    language: body.language,
    category,
    mark,
    ...(rating ? { rating } : {}),
    ...(tier ? { tier } : {}),
    ...(authorLabel !== undefined ? { authorLabel } : {}),
    ...(features !== undefined ? { features } : {}),
    ...(artwork !== undefined ? { artwork } : {}),
    ...(serverScope !== undefined ? { serverScope } : {}),
    ...(topics !== undefined ? { topics } : {}),
    ...(primaryPurpose ? { primaryPurpose } : {}),
    section: body.section,
    position: position as number,
    hidden,
    ...(homeGroup ? { homeGroup } : {}),
    ...(needsProxy ? { needsProxy } : {}),
    ...(requiresDownload ? { requiresDownload } : {}),
    ...(hasPaidFeatures ? { hasPaidFeatures } : {}),
    ...(checkedAt ? { checkedAt } : {}),
  };
}

const requiredSitePlaceholders: Record<string, unknown> = {
  id: 'placeholder',
  title: 'placeholder',
  url: 'https://example.com/',
  language: 'en',
  category: 'placeholder',
  mark: 'x',
  section: 'websites',
};

function describeSiteEntry(value: unknown): string {
  const id = value && typeof value === 'object' ? (value as Record<string, unknown>).id : undefined;
  return typeof id === 'string' && id ? ` (${id.slice(0, 80)})` : '';
}

/** Name the fields that make an entry invalid, so CMS editors see what to fix in build logs. */
export function invalidSiteFields(value: unknown): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return ['entry must be an object'];
  const body = value as Record<string, unknown>;
  const unknown = Object.keys(body).filter((key) => !allowedSiteKeys.has(key));
  if (unknown.length) return unknown.map((key) => `unknown field ${key}`);
  const fields: string[] = [];
  for (const key of allowedSiteKeys) {
    const candidate: Record<string, unknown> = { ...body };
    if (key in requiredSitePlaceholders) candidate[key] = requiredSitePlaceholders[key];
    else delete candidate[key];
    if (validateNavigationSite(candidate)) fields.push(key in body ? key : `missing ${key}`);
  }
  return fields;
}

export function detectForbiddenPrivateKeys(value: unknown, path = '$'): string[] {
  const hits: string[] = [];
  if (!value || typeof value !== 'object') return hits;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      hits.push(...detectForbiddenPrivateKeys(item, `${path}[${index}]`));
    });
    return hits;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (forbiddenPrivateKeys.has(key)) hits.push(`${path}.${key}`);
    hits.push(...detectForbiddenPrivateKeys(nested, `${path}.${key}`));
  }
  return hits;
}

/**
 * Apply D1 navigation_site_overrides rows over base seed entries.
 * Mirrors original override and tombstone semantics, and strips the three separated tools
 * (tool-trade, tool-atlas, tool-leveling).
 */
export function mergeNavigationOverrides(
  seeds: readonly NavigationSite[],
  overrides: readonly D1NavigationOverrideRow[],
): NavigationSite[] {
  const seedMap = new Map<string, NavigationSite>();
  for (const seed of seeds) {
    const valid = validateNavigationSite(seed);
    if (!valid) throw new Error(`Invalid seed site: ${seed.id}`);
    seedMap.set(valid.id, valid);
  }

  const merged = new Map<string, NavigationSite>(seedMap);
  for (const row of overrides) {
    if (!isNavigationSiteId(row.id)) {
      throw new Error(`Invalid override site id: ${String(row.id)}`);
    }
    if (row.deleted === 1) {
      merged.delete(row.id);
      continue;
    }
    const seed = seedMap.get(row.id);
    const parsed = JSON.parse(row.data_json ?? 'null');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`Invalid override data_json for site: ${row.id}`);
    }
    const combined = {
      ...(seed?.serverScope ? { serverScope: seed.serverScope } : {}),
      ...(seed?.topics ? { topics: seed.topics } : {}),
      ...parsed,
      id: row.id,
    };
    const site = validateNavigationSite(combined);
    if (!site) throw new Error(`Invalid merged override site: ${row.id}`);
    merged.set(site.id, site);
  }

  const sites = [...merged.values()]
    .filter((site) => !isUnlistedTool(site.id))
    .sort(compareNavigationSites);
  if (sites.length > MAX_CATALOG_SITES) {
    throw new Error(`Catalog exceeds maximum of ${MAX_CATALOG_SITES} sites.`);
  }
  return sites;
}

export function buildNavigationDocument(
  sites: readonly NavigationSite[],
  categories: readonly NavigationCategory[] = defaultNavigationCategories,
): NavigationDocument {
  const normalizedSites = sites
    .map((site) => {
      const valid = validateNavigationSite(site);
      if (!valid) throw new Error(`Invalid navigation site: ${String((site as any)?.id)}`);
      return valid;
    })
    .filter((site) => !isUnlistedTool(site.id))
    .sort(compareNavigationSites);

  const normalizedCategories = [...categories]
    .map((category) => ({
      id: category.id.trim(),
      name: category.name.trim(),
      order: category.order,
    }))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  const document: NavigationDocument = {
    schemaVersion: NAVIGATION_SCHEMA_VERSION,
    categories: normalizedCategories,
    sites: normalizedSites,
  };
  const check = validateNavigationDocument(document);
  if (!check.ok) {
    throw new Error(`Generated navigation document is invalid:\n- ${check.errors.join('\n- ')}`);
  }
  return check.data;
}

export function validateNavigationDocument(
  value: unknown,
): { ok: true; data: NavigationDocument } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const privateHits = detectForbiddenPrivateKeys(value);
  if (privateHits.length) {
    errors.push(`Forbidden private/sensitive keys detected: ${privateHits.join(', ')}`);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, errors: ['Navigation document must be a JSON object.'] };
  }

  const doc = value as Record<string, unknown>;
  const unknownTopKeys = Object.keys(doc).filter(
    (key) => !['schemaVersion', 'categories', 'sites'].includes(key),
  );
  if (unknownTopKeys.length) {
    errors.push(`Unexpected top-level keys: ${unknownTopKeys.join(', ')}`);
  }
  if (doc.schemaVersion !== NAVIGATION_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${NAVIGATION_SCHEMA_VERSION}.`);
  }

  const categories: NavigationCategory[] = [];
  const categoryIds = new Set<string>();
  if (!Array.isArray(doc.categories) || doc.categories.length === 0) {
    errors.push('categories must be a non-empty array.');
  } else {
    doc.categories.forEach((rawCategory, index) => {
      if (!rawCategory || typeof rawCategory !== 'object' || Array.isArray(rawCategory)) {
        errors.push(`categories[${index}] must be an object.`);
        return;
      }
      const cat = rawCategory as Record<string, unknown>;
      const badKeys = Object.keys(cat).filter((key) => !['id', 'name', 'order'].includes(key));
      if (badKeys.length) {
        errors.push(`categories[${index}] has unsupported keys: ${badKeys.join(', ')}`);
      }
      if (!isCategoryId(cat.id)) {
        errors.push(`categories[${index}].id must be a valid slug.`);
        return;
      }
      if (categoryIds.has(cat.id)) {
        errors.push(`Duplicate category id: ${cat.id}`);
        return;
      }
      const name = cleanText(cat.name, 40);
      if (!name) {
        errors.push(`categories[${index}].name must be 1..40 printable characters.`);
        return;
      }
      if (!Number.isSafeInteger(cat.order) || (cat.order as number) < 0) {
        errors.push(`categories[${index}].order must be a non-negative integer.`);
        return;
      }
      categoryIds.add(cat.id);
      categories.push({ id: cat.id, name, order: cat.order as number });
    });
  }

  const sites: NavigationSite[] = [];
  const siteIds = new Set<string>();
  const siteUrls = new Set<string>();
  if (!Array.isArray(doc.sites)) {
    errors.push('sites must be an array.');
  } else {
    if (doc.sites.length > MAX_CATALOG_SITES) {
      errors.push(`sites exceeds maximum length of ${MAX_CATALOG_SITES}.`);
    }
    doc.sites.forEach((rawSite, index) => {
      const site = validateNavigationSite(rawSite);
      if (!site) {
        const label = describeSiteEntry(rawSite);
        const fields = invalidSiteFields(rawSite);
        errors.push(
          `sites[${index}]${label} failed schema validation${fields.length ? `: ${fields.join(', ')}` : '.'}`,
        );
        return;
      }
      if (isUnlistedTool(site.id)) {
        errors.push(`sites[${index}] contains separated unlisted tool id: ${site.id}`);
        return;
      }
      if (siteIds.has(site.id)) {
        errors.push(`Duplicate site id: ${site.id}`);
        return;
      }
      if (siteUrls.has(site.url)) {
        errors.push(`Duplicate site url: ${site.url}`);
        return;
      }
      siteIds.add(site.id);
      siteUrls.add(site.url);
      sites.push(site);
    });
  }

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      schemaVersion: NAVIGATION_SCHEMA_VERSION,
      categories,
      sites,
    },
  };
}
