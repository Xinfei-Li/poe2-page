import {
  guestbookMessage,
  type GuestbookInput,
  type GuestbookMessage,
  type GuestbookStatus,
  type GuestbookUpdate,
} from '../../../../shared/guestbook';

const endpoint = '/market/api/guestbook';
export const guestbookPageSize = 20;
export type GuestbookFilter = GuestbookStatus | 'all';
export interface GuestbookPage {
  messages: GuestbookMessage[];
  hasMore: boolean;
}

export class GuestbookError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'GuestbookError';
  }
}

async function request(path: string, options: RequestInit = {}): Promise<Record<string, unknown>> {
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
        ? '网络连接中断，暂时无法确认是否保存。内容已保留，请稍后核实或重试。'
        : '无法读取留言，请检查网络后重试。',
    );
  }
  const body: unknown = await response.json().catch(() => null);
  const result =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  if (!response.ok) {
    throw new GuestbookError(
      typeof result?.error === 'string' ? result.error : `请求失败（${response.status}），请重试。`,
      response.status,
    );
  }
  if (!result) throw new Error('无法确认操作结果，请稍后刷新核实。');
  return result;
}

export async function listGuestbook(
  page: number,
  signal: AbortSignal,
  filter?: GuestbookFilter,
): Promise<GuestbookPage> {
  const query = new URLSearchParams({
    limit: String(guestbookPageSize),
    offset: String(page * guestbookPageSize),
  });
  if (filter && filter !== 'all') query.set('status', filter);
  const body = await request(`${endpoint}${filter ? '/admin' : ''}?${query}`, { signal });
  if (!Array.isArray(body.messages) || typeof body.hasMore !== 'boolean') {
    throw new Error('留言数据格式有误，请稍后重试。');
  }
  const messages = body.messages.map(guestbookMessage);
  if (messages.some((message) => message === null))
    throw new Error('留言数据格式有误，请稍后重试。');
  return { messages: messages as GuestbookMessage[], hasMore: body.hasMore };
}

export async function submitGuestbook(input: GuestbookInput): Promise<void> {
  const body = await request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (body.accepted !== true) throw new Error('无法确认留言是否收到，内容已保留，请稍后重试。');
}

export async function updateGuestbook(
  id: string,
  update: GuestbookUpdate,
): Promise<GuestbookMessage> {
  const body = await request(`${endpoint}/admin/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  });
  const message = guestbookMessage(body.message);
  if (!message) throw new Error('无法确认保存结果，请刷新留言核实。');
  return message;
}

export async function deleteGuestbook(id: string): Promise<void> {
  const body = await request(`${endpoint}/admin/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (body.ok !== true) throw new Error('无法确认删除结果，请刷新留言核实。');
}

export function guestbookTime(value: number): string {
  return new Date(value).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}
