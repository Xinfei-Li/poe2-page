import { admin, hash } from '../../market/server/auth.ts';
import { json } from '../../market/server/http.ts';
import { guestbookInput, guestbookStatuses, guestbookUpdate } from '../shared/guestbook.ts';
import type { Statement } from './navigation-catalog-api.ts';
import { readJson } from './read-json.ts';

interface GuestbookEnv {
  DB: { prepare(sql: string): Statement };
  ADMIN_PASSWORD?: string;
}
const publicPath = '/market/api/guestbook';
const adminPath = publicPath + '/admin';
const hour = 3_600_000;
const columns =
  'id,name,content,reply,status,created_at AS createdAt,updated_at AS updatedAt,replied_at AS repliedAt';

async function submit(request: Request, env: GuestbookEnv): Promise<Response> {
  const parsed = await readJson(request, 8 * 1024);
  if (parsed.error) return parsed.error;
  const input = guestbookInput(parsed.value);
  if (!input) return json({ error: '请填写 1–1000 字留言，昵称最多 30 字。' }, 400);
  if (!env.ADMIN_PASSWORD) return json({ error: '留言板暂未配置。' }, 503);
  const now = Date.now();
  const bucket = Math.floor(now / hour);
  // The rotating, secret-salted key is used only for a short-lived abuse limit.
  const ipHash = await hash(
    `${env.ADMIN_PASSWORD}\u0000guestbook\u0000${bucket}\u0000${request.headers.get('cf-connecting-ip') || 'local'}`,
  );
  await env.DB.prepare('DELETE FROM guestbook_limits WHERE reset<=?').bind(now).run();
  const allowance = await env.DB.prepare(
    'INSERT INTO guestbook_limits(ip_hash,count,reset) VALUES(?,1,?) ' +
      'ON CONFLICT(ip_hash) DO UPDATE SET count=count+1 WHERE count<10 RETURNING count',
  )
    .bind(ipHash, (bucket + 1) * hour)
    .first();
  if (!allowance) {
    const response = json({ error: '留言过于频繁，请稍后再试。' }, 429);
    response.headers.set(
      'Retry-After',
      String(Math.max(1, Math.ceil(((bucket + 1) * hour - now) / 1000))),
    );
    return response;
  }
  const fingerprint = await hash(
    `${env.ADMIN_PASSWORD}\u0000guestbook-message\u0000${input.name}\u0000${input.content}`,
  );
  // Approval is explicit: newly accepted messages never enter the public list automatically.
  await env.DB.prepare(
    'INSERT INTO guestbook_messages(id,name,content,status,reply,created_at,updated_at,replied_at,fingerprint) ' +
      "SELECT ?,?,?,'pending','',?,?,NULL,? WHERE NOT EXISTS " +
      '(SELECT 1 FROM guestbook_messages WHERE fingerprint=? AND created_at>?) RETURNING id',
  )
    .bind(
      crypto.randomUUID(),
      input.name,
      input.content,
      now,
      now,
      fingerprint,
      fingerprint,
      now - hour,
    )
    .first();
  // Identical replies conceal whether somebody else has already sent the same message.
  return json({ accepted: true }, 202);
}

async function list(env: GuestbookEnv, url: URL, isAdmin: boolean): Promise<Response> {
  const rawLimit = url.searchParams.get('limit') ?? '20';
  const rawOffset = url.searchParams.get('offset') ?? '0';
  const requestedStatus = url.searchParams.get('status');
  const limit = Number(rawLimit);
  const offset = Number(rawOffset);
  const allowedKeys = isAdmin ? ['limit', 'offset', 'status'] : ['limit', 'offset'];
  if (
    [...url.searchParams.keys()].some(
      (key) => !allowedKeys.includes(key) || url.searchParams.getAll(key).length !== 1,
    ) ||
    !/^\d+$/.test(rawLimit) ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !/^\d+$/.test(rawOffset) ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > 10_000 ||
    (requestedStatus !== null && !guestbookStatuses.some((status) => status === requestedStatus))
  )
    return json({ error: '分页或状态参数无效。' }, 400);
  const status = isAdmin ? requestedStatus : 'published';
  const values = status === null ? [limit + 1, offset] : [status, limit + 1, offset];
  const result = await env.DB.prepare(
    `SELECT ${columns} FROM guestbook_messages ${status === null ? '' : 'WHERE status=? '}ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
  )
    .bind(...values)
    .all();
  return json({ messages: result.results.slice(0, limit), hasMore: result.results.length > limit });
}

export async function guestbookApi(
  request: Request,
  env: GuestbookEnv,
  url = new URL(request.url),
): Promise<Response | null> {
  const path = url.pathname;
  if (path !== publicPath && path !== adminPath && !path.startsWith(adminPath + '/')) return null;
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== url.origin)
    return json({ error: '无效来源。' }, 403);
  if (path === publicPath) {
    if (request.method === 'GET') return list(env, url, false);
    if (request.method === 'POST') return submit(request, env);
    return json({ error: 'Method not allowed' }, 405);
  }
  if (!(await admin(request, env))) return json({ error: '只有站长可以管理留言。' }, 403);
  if (path === adminPath)
    return request.method === 'GET'
      ? list(env, url, true)
      : json({ error: 'Method not allowed' }, 405);
  const id = path.slice(adminPath.length + 1);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))
    return json({ error: '留言编号无效。' }, 400);
  if (!['PATCH', 'DELETE'].includes(request.method))
    return json({ error: 'Method not allowed' }, 405);
  if (request.method === 'DELETE') {
    const removed = await env.DB.prepare('DELETE FROM guestbook_messages WHERE id=? RETURNING id')
      .bind(id)
      .first();
    return removed ? json({ ok: true }) : json({ error: '留言不存在。' }, 404);
  }
  const parsed = await readJson(request, 8 * 1024);
  if (parsed.error) return parsed.error;
  const update = guestbookUpdate(parsed.value);
  if (!update) return json({ error: '留言状态或回复无效，回复最多 1000 字。' }, 400);
  const hasReply = update.reply !== undefined;
  const now = Date.now();
  const message = await env.DB.prepare(
    `UPDATE guestbook_messages SET status=COALESCE(?,status),reply=CASE WHEN ? THEN ? ELSE reply END,` +
      `replied_at=CASE WHEN ? THEN ? ELSE replied_at END,updated_at=? WHERE id=? RETURNING ${columns}`,
  )
    .bind(
      update.status ?? null,
      hasReply ? 1 : 0,
      update.reply ?? null,
      hasReply ? 1 : 0,
      update.reply ? now : null,
      now,
      id,
    )
    .first();
  return message ? json({ message }) : json({ error: '留言不存在。' }, 404);
}
