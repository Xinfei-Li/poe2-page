export const guestbookStatuses = ['pending', 'published', 'hidden'] as const;
export type GuestbookStatus = (typeof guestbookStatuses)[number];
export const guestbookStatusLabels: Record<GuestbookStatus, string> = {
  pending: '待审核',
  published: '已公开',
  hidden: '已隐藏',
};
export const guestbookLimits = { name: 30, content: 1000, reply: 1000 } as const;

export interface GuestbookInput {
  name?: string;
  content: string;
}
export interface GuestbookUpdate {
  status?: GuestbookStatus;
  reply?: string;
}
export interface GuestbookMessage {
  id: string;
  name: string;
  content: string;
  reply: string;
  status: GuestbookStatus;
  createdAt: number;
  updatedAt: number;
  repliedAt: number | null;
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function text(value: unknown, max: number, multiline = false): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/\r\n?/g, '\n').trim();
  const controls = multiline ? /[\u0000-\u0008\u000b-\u001f\u007f]/u : /[\u0000-\u001f\u007f]/u;
  return normalized.length <= max && !controls.test(normalized) ? normalized : null;
}
export function guestbookInput(value: unknown): Required<GuestbookInput> | null {
  const body = object(value);
  if (!body || Object.keys(body).some((key) => !['name', 'content'].includes(key))) return null;
  const name = body.name === undefined ? '' : text(body.name, guestbookLimits.name);
  const content = text(body.content, guestbookLimits.content, true);
  return name !== null && content ? { name: name || '访客', content } : null;
}
export function guestbookUpdate(value: unknown): GuestbookUpdate | null {
  const body = object(value);
  if (
    !body ||
    !Object.keys(body).length ||
    Object.keys(body).some((key) => !['status', 'reply'].includes(key))
  )
    return null;
  const result: GuestbookUpdate = {};
  if ('status' in body) {
    if (!guestbookStatuses.some((status) => status === body.status)) return null;
    result.status = body.status as GuestbookStatus;
  }
  if ('reply' in body) {
    const reply = text(body.reply, guestbookLimits.reply, true);
    if (reply === null) return null;
    result.reply = reply;
  }
  return result;
}
export function guestbookMessage(value: unknown): GuestbookMessage | null {
  const body = object(value);
  if (
    !body ||
    Object.keys(body).length !== 8 ||
    !['id', 'name', 'content', 'reply', 'status', 'createdAt', 'updatedAt', 'repliedAt'].every(
      (key) => key in body,
    ) ||
    typeof body.id !== 'string' ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.id) ||
    !Number.isSafeInteger(body.createdAt) ||
    (body.createdAt as number) < 0 ||
    !Number.isSafeInteger(body.updatedAt) ||
    (body.updatedAt as number) < (body.createdAt as number) ||
    (body.repliedAt !== null &&
      (!Number.isSafeInteger(body.repliedAt) || (body.repliedAt as number) < 0))
  )
    return null;
  const input = guestbookInput({ name: body.name, content: body.content });
  const update = guestbookUpdate({ status: body.status, reply: body.reply });
  if (!input || !update || !!update.reply !== (body.repliedAt !== null)) return null;
  return { ...body, ...input, ...update } as unknown as GuestbookMessage;
}
