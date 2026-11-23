import type { CatalogInput, CatalogSite } from '../../../../shared/navigation-catalog';

const endpoint = '/market/api/navigation/sites';

export class CatalogAdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'CatalogAdminError';
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...options.headers },
    });
  } catch (reason) {
    if (options.signal?.aborted) throw reason;
    throw new Error(
      options.method
        ? '请求未完成，无法确认更改是否保存。请检查网络，并刷新目录核实后重试。'
        : '无法读取公共目录，请检查网络后重试。',
    );
  }
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  if (!response.ok) {
    throw new CatalogAdminError(
      typeof body?.error === 'string' ? body.error : `请求失败（${response.status}），请重试。`,
      response.status,
    );
  }
  if (body === null) throw new Error('无法确认操作结果，请刷新目录后重试。');
  return body as T;
}

export function listCatalogSites(signal: AbortSignal): Promise<{ sites: CatalogSite[] }> {
  return request(endpoint, { signal });
}

export function saveCatalogSite(input: CatalogInput, id?: string): Promise<{ site: CatalogSite }> {
  return request(id ? `${endpoint}/${encodeURIComponent(id)}` : endpoint, {
    method: id ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function deleteCatalogSite(id: string): Promise<{ ok: true }> {
  return request(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function reorderCatalogSites(ids: string[]): Promise<{ sites: CatalogSite[] }> {
  return request(`${endpoint}/reorder`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
}

export function editableCatalogInput(site: CatalogSite): CatalogInput {
  const { id: _id, ...input } = site;
  return input;
}
