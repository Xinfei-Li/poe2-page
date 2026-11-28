import { navigationLanguages, publicWebsiteUrl } from './navigation-validation.ts';
import { isServerScope, isSiteTopic, type SiteTaxonomy } from './navigation-taxonomy.ts';

export interface CatalogSite extends SiteTaxonomy {
  id: string;
  title: string;
  url: string;
  description: string;
  language: (typeof navigationLanguages)[number];
  category: string;
  mark: string;
  authorLabel?: string;
  features?: string[];
  artwork?: 'trade' | 'atlas' | 'leveling' | 'regex';
  section: 'websites' | 'tools';
  position: number;
  hidden: boolean;
}

export type CatalogInput = Omit<CatalogSite, 'id'>;
export const maxCatalogSites = 500;
const unlistedToolIds = new Set(['tool-trade', 'tool-atlas', 'tool-leveling']);

/** These tools keep their URLs and records; discovery now belongs to xinfei.li. */
export function isUnlistedTool(id: string): boolean {
  return unlistedToolIds.has(id);
}

export function isPublicCatalogSite(site: Pick<CatalogSite, 'id' | 'hidden'>): boolean {
  return !site.hidden && !isUnlistedTool(site.id);
}

const artworkNames = ['trade', 'atlas', 'leveling', 'regex'] as const;
const inputKeys = new Set([
  'title',
  'url',
  'description',
  'language',
  'category',
  'mark',
  'authorLabel',
  'features',
  'artwork',
  'section',
  'position',
  'hidden',
  'serverScope',
  'topics',
]);

export function isCatalogSiteId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (/^[a-z0-9][a-z0-9-]{0,63}$/.test(value) ||
      /^site:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value))
  );
}

/** Relative tool links stay on the current origin, including in the isolated preview. */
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

function text(value: unknown, max: number, allowEmpty = false): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return (!allowEmpty && !trimmed) || trimmed.length > max || /[\u0000-\u001f\u007f]/u.test(value)
    ? null
    : trimmed;
}

export function catalogInput(value: unknown): CatalogInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !inputKeys.has(key))) return null;
  const title = text(body.title, 60);
  const description = text(body.description, 160, true);
  const category = text(body.category, 40);
  const mark = text(body.mark, 8);
  const url = catalogWebsiteUrl(body.url);
  if (
    !title ||
    description === null ||
    !category ||
    !mark ||
    !url ||
    !navigationLanguages.some((language) => language === body.language) ||
    (body.section !== 'websites' && body.section !== 'tools') ||
    !Number.isSafeInteger(body.position) ||
    (body.position as number) < 0 ||
    (body.position as number) > 1_000_000 ||
    typeof body.hidden !== 'boolean'
  )
    return null;
  const result: CatalogInput = {
    title,
    url,
    description,
    language: body.language as CatalogSite['language'],
    category,
    mark,
    section: body.section as CatalogSite['section'],
    position: body.position as number,
    hidden: body.hidden,
  };
  if (body.authorLabel !== undefined) {
    const authorLabel = text(body.authorLabel, 60, true);
    if (authorLabel === null) return null;
    if (authorLabel) result.authorLabel = authorLabel;
  }
  if (body.features !== undefined) {
    if (!Array.isArray(body.features) || body.features.length > 6) return null;
    const features = body.features.map((feature) => text(feature, 50));
    if (features.some((feature) => feature === null)) return null;
    result.features = features as string[];
  }
  if (body.artwork !== undefined) {
    if (!artworkNames.some((artwork) => artwork === body.artwork)) return null;
    result.artwork = body.artwork as CatalogSite['artwork'];
  }
  if (body.serverScope !== undefined) {
    if (!isServerScope(body.serverScope)) return null;
    result.serverScope = body.serverScope;
  }
  if (body.topics !== undefined) {
    if (
      !Array.isArray(body.topics) ||
      body.topics.length > 6 ||
      !body.topics.every(isSiteTopic) ||
      new Set(body.topics).size !== body.topics.length
    )
      return null;
    result.topics = body.topics;
  }
  return result;
}

export function catalogSite(value: unknown): CatalogSite | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { id, ...rest } = value as Record<string, unknown>;
  if (!isCatalogSiteId(id)) return null;
  const input = catalogInput(rest);
  return input ? { id, ...input } : null;
}

export function compareCatalogSites(a: CatalogSite, b: CatalogSite): number {
  return (
    (a.section === b.section ? 0 : a.section === 'websites' ? -1 : 1) ||
    a.position - b.position ||
    a.id.localeCompare(b.id)
  );
}
