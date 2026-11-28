import { websiteCatalog } from '../data/navigation.ts';
import {
  catalogInput,
  catalogSite,
  compareCatalogSites,
  isCatalogSiteId,
  isPublicCatalogSite,
  maxCatalogSites,
  type CatalogInput,
  type CatalogSite,
} from '../shared/navigation-catalog.ts';
import { admin } from '../../market/server/auth.ts';
import { json } from '../../market/server/http.ts';
import { readJson } from './read-json.ts';

export interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface CatalogEnv {
  DB: {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<{ meta: { changes: number }; results?: unknown[] }[]>;
  };
}
interface OverrideRow {
  id: string;
  data_json: string | null;
  deleted: number;
}

const catalogPath = '/market/api/navigation/catalog';
const sitesPath = '/market/api/navigation/sites';
const defaultJson = JSON.stringify(websiteCatalog);
const defaultSites = new Map(websiteCatalog.map((site) => [site.id, site]));
const effectiveIdsSql = `
  SELECT id FROM navigation_site_overrides WHERE deleted=0
  UNION ALL
  SELECT json_extract(seed.value,'$.id') AS id FROM json_each(?) AS seed
  WHERE NOT EXISTS(SELECT 1 FROM navigation_site_overrides WHERE id=json_extract(seed.value,'$.id'))
`;
const duplicateUrlSql = `
  EXISTS(SELECT 1 FROM navigation_site_overrides WHERE deleted=0 AND id<>? AND json_extract(data_json,'$.url')=?)
  OR EXISTS(SELECT 1 FROM json_each(?) AS seed WHERE json_extract(seed.value,'$.id')<>?
    AND json_extract(seed.value,'$.url')=?
    AND NOT EXISTS(SELECT 1 FROM navigation_site_overrides WHERE id=json_extract(seed.value,'$.id')))
`;
const readOverridesSql =
  'SELECT id,data_json,deleted FROM navigation_site_overrides WHERE deleted=0 OR id IN ' +
  "(SELECT json_extract(value,'$.id') FROM json_each(?)) LIMIT ?";

function savedSite(row: OverrideRow): CatalogSite {
  const seed = defaultSites.get(row.id);
  // Fill only fields absent from pre-taxonomy overrides; explicit admin choices win.
  const site = catalogSite({
    ...(seed?.serverScope ? { serverScope: seed.serverScope } : {}),
    ...(seed?.topics ? { topics: seed.topics } : {}),
    ...JSON.parse(row.data_json ?? 'null'),
    id: row.id,
  });
  if (!site) throw new Error('Invalid saved navigation catalog.');
  return site;
}

function mergeCatalog(rows: OverrideRow[]): CatalogSite[] {
  const sites = new Map(defaultSites);
  for (const row of rows) {
    if (row.deleted === 1) {
      sites.delete(row.id);
      continue;
    }
    sites.set(row.id, savedSite(row));
  }
  if (sites.size > maxCatalogSites) throw new Error('Navigation catalog exceeds its site limit.');
  return [...sites.values()].sort(compareCatalogSites);
}

/** Default data is only the base layer; every saved override and tombstone wins over it. */
export async function readNavigationCatalog(env: CatalogEnv): Promise<CatalogSite[]> {
  const rows = await env.DB.prepare(readOverridesSql)
    .bind(defaultJson, maxCatalogSites + websiteCatalog.length + 1)
    .all<OverrideRow>();
  return mergeCatalog(rows.results);
}

/** Read one card by primary key; includes hidden cards, but tombstones never fall back. */
export async function readNavigationSite(env: CatalogEnv, id: string): Promise<CatalogSite | null> {
  if (!isCatalogSiteId(id)) return null;
  const row = await env.DB.prepare(
    'SELECT id,data_json,deleted FROM navigation_site_overrides WHERE id=?',
  )
    .bind(id)
    .first<OverrideRow>();
  if (row) return row.deleted === 1 ? null : savedSite(row);
  return catalogSite(defaultSites.get(id));
}

async function saveSite(env: CatalogEnv, id: string, input: CatalogInput, creating: boolean) {
  // The URL and capacity checks are inside the write statement to cover concurrent editors.
  const changed = await env.DB.prepare(
    'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) SELECT ?,?,0,? WHERE NOT (' +
      duplicateUrlSql +
      ')' +
      (creating ? ` AND (SELECT COUNT(*) FROM (${effectiveIdsSql}))<?` : '') +
      ' ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json,updated_at=excluded.updated_at ' +
      'WHERE navigation_site_overrides.deleted=0 RETURNING id',
  )
    .bind(
      id,
      JSON.stringify(input),
      Date.now(),
      id,
      input.url,
      defaultJson,
      id,
      input.url,
      ...(creating ? [defaultJson, maxCatalogSites] : []),
    )
    .first();
  if (!changed)
    return json({ error: '目录已变化、网址重复或已达 500 个网站上限，请刷新后重试。' }, 409);
  return json({ site: { id, ...input } }, creating ? 201 : 200);
}

async function reorder(request: Request, env: CatalogEnv, sites: CatalogSite[]) {
  const parsed = await readJson(request, 40 * 1024);
  if (parsed.error) return parsed.error;
  const body = parsed.value;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !('ids' in body) ||
    !Array.isArray(body.ids) ||
    body.ids.length > maxCatalogSites ||
    !body.ids.every(isCatalogSiteId) ||
    new Set(body.ids).size !== body.ids.length
  )
    return json({ error: '排序须包含每个现有网站，且每个编号恰好一次。' }, 400);
  const ids = body.ids as string[];
  const currentIds = new Set(sites.map((site) => site.id));
  if (ids.length !== sites.length || ids.some((id) => !currentIds.has(id)))
    return json({ error: '网站目录已变化，请刷新后再排序。' }, 409);
  if (!ids.length) return json({ sites: [] });
  const idsJson = JSON.stringify(ids);
  // Two queries handle even 500 cards within D1's per-request query limit. The write checks
  // the current ID set and changes only positions, retaining concurrently saved metadata.
  const results = await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) ' +
        "SELECT ordering.value,json_set(json_remove(COALESCE(saved.data_json,seed.value),'$.id'),'$.position',CAST(ordering.key AS INTEGER)),0,? " +
        'FROM json_each(?) AS ordering ' +
        'LEFT JOIN navigation_site_overrides AS saved ON saved.id=ordering.value ' +
        "LEFT JOIN json_each(?) AS seed ON json_extract(seed.value,'$.id')=ordering.value WHERE " +
        `(SELECT COUNT(*)=? AND COALESCE(SUM(id NOT IN (SELECT value FROM json_each(?))),0)=0 FROM (${effectiveIdsSql})) ` +
        'ON CONFLICT(id) DO UPDATE SET data_json=excluded.data_json,updated_at=excluded.updated_at ' +
        'WHERE navigation_site_overrides.deleted=0',
    ).bind(Date.now(), idsJson, defaultJson, ids.length, idsJson, defaultJson),
    env.DB.prepare(readOverridesSql).bind(defaultJson, maxCatalogSites + websiteCatalog.length + 1),
  ]);
  if (results[0].meta.changes !== ids.length)
    return json({ error: '网站目录已变化，请刷新后再排序。' }, 409);
  return json({ sites: mergeCatalog(results[1].results as OverrideRow[]) });
}

export async function navigationCatalogApi(
  request: Request,
  env: CatalogEnv,
  url = new URL(request.url),
): Promise<Response | null> {
  const path = url.pathname;
  if (path !== catalogPath && path !== sitesPath && !path.startsWith(sitesPath + '/')) return null;
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== url.origin)
    return json({ error: '无效来源。' }, 403);
  if (path === catalogPath) {
    if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
    return json({ sites: (await readNavigationCatalog(env)).filter(isPublicCatalogSite) });
  }
  if (!(await admin(request, env))) return json({ error: '只有站长可以管理公共网站。' }, 403);
  if (path === sitesPath && request.method === 'GET')
    return json({ sites: await readNavigationCatalog(env) });
  if (path === sitesPath + '/reorder') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    return reorder(request, env, await readNavigationCatalog(env));
  }
  const creating = path === sitesPath && request.method === 'POST';
  if (!creating && (path === sitesPath || !['PUT', 'DELETE'].includes(request.method)))
    return json({ error: 'Method not allowed' }, 405);
  let id: string;
  try {
    id = creating
      ? `site:${crypto.randomUUID()}`
      : decodeURIComponent(path.slice(sitesPath.length + 1));
  } catch {
    return json({ error: '网站编号无效。' }, 400);
  }
  if (!isCatalogSiteId(id)) return json({ error: '网站编号无效。' }, 400);
  const sites = await readNavigationCatalog(env);
  if (!creating && !sites.some((site) => site.id === id))
    return json({ error: '网站不存在。' }, 404);
  if (request.method === 'DELETE') {
    await env.DB.prepare(
      'INSERT INTO navigation_site_overrides(id,data_json,deleted,updated_at) VALUES(?,NULL,1,?) ' +
        'ON CONFLICT(id) DO UPDATE SET data_json=NULL,deleted=1,updated_at=excluded.updated_at',
    )
      .bind(id, Date.now())
      .run();
    return json({ ok: true });
  }
  const parsed = await readJson(request, 8 * 1024);
  if (parsed.error) return parsed.error;
  const input = catalogInput(parsed.value);
  if (!input) return json({ error: '网站卡片资料无效，请检查网址、文字长度、语言和排序。' }, 400);
  if (sites.some((site) => site.id !== id && site.url === input.url))
    return json({ error: '这个网址已存在于公共目录中。' }, 409);
  if (creating && sites.length >= maxCatalogSites)
    return json({ error: '公共目录最多保存 500 个网站。' }, 409);
  return saveSite(env, id, input, creating);
}
