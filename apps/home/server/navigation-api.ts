import { admin, hash } from '../../market/server/auth.ts';
import { json } from '../../market/server/http.ts';
import { submissionInput, submissionStatuses } from '../shared/navigation-validation.ts';

interface DatabaseStatement {
  bind(...values: (string | number)[]): DatabaseStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

interface NavigationEnv {
  DB: { prepare(sql: string): DatabaseStatement };
  ADMIN_PASSWORD?: string;
}

const collectionPath = '/market/api/navigation/submissions';
const maxBodyBytes = 4096;
const hour = 60 * 60 * 1000;
const columns = 'id,title,url,description,language,status,created_at AS createdAt';

async function readJson(request: Request): Promise<{ value?: unknown; error?: Response }> {
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
  )
    return { error: json({ error: '请使用 JSON 格式。' }, 415) };
  if (Number(request.headers.get('content-length')) > maxBodyBytes)
    return { error: json({ error: '请求不能超过 4 KB。' }, 413) };
  const reader = request.body?.getReader();
  if (!reader) return { error: json({ error: '请求格式错误。' }, 400) };
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBodyBytes) {
        await reader.cancel();
        return { error: json({ error: '请求不能超过 4 KB。' }, 413) };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
  } catch {
    return { error: json({ error: '请求格式错误。' }, 400) };
  } finally {
    reader.releaseLock();
  }
}

async function submit(request: Request, env: NavigationEnv): Promise<Response> {
  const parsed = await readJson(request);
  if (parsed.error) return parsed.error;
  const input = submissionInput(parsed.value);
  if (!input) return json({ error: '网站资料无效，请检查名称、公开网址、描述及语言。' }, 400);
  if (!env.ADMIN_PASSWORD) return json({ error: '网站收件箱暂未配置。' }, 503);
  const now = Date.now();
  // The secret prevents dictionary recovery of IPs. Neither raw IPs nor browsing history are stored.
  const ipHash = await hash(
    `${env.ADMIN_PASSWORD}\u0000navigation\u0000${request.headers.get('cf-connecting-ip') || 'local'}`,
  );
  await env.DB.prepare('DELETE FROM navigation_submission_limits WHERE reset<=?').bind(now).run();
  const allowance = await env.DB.prepare(
    'INSERT INTO navigation_submission_limits(ip_hash,count,reset) VALUES(?,1,?) ' +
      'ON CONFLICT(ip_hash) DO UPDATE SET count=count+1 WHERE count<20 RETURNING count',
  )
    .bind(ipHash, now + hour)
    .first();
  if (!allowance) {
    const response = json({ error: '提交次数过多，请一小时后重试。' }, 429);
    response.headers.set('Retry-After', '3600');
    return response;
  }
  const id = crypto.randomUUID();
  // One atomic statement prevents concurrent requests from duplicating the same URL for an hour.
  await env.DB.prepare(
    "INSERT INTO navigation_submissions(id,title,url,description,language,status,created_at) SELECT ?,?,?,?,?,'pending',? " +
      'WHERE NOT EXISTS(SELECT 1 FROM navigation_submissions WHERE url=? AND created_at>?) RETURNING id',
  )
    .bind(id, input.title, input.url, input.description, input.language, now, input.url, now - hour)
    .first();
  // The public response must not reveal whether someone else submitted this URL.
  return json({ accepted: true }, 202);
}

async function list(env: NavigationEnv, url: URL): Promise<Response> {
  const rawLimit = url.searchParams.get('limit') ?? '50';
  const rawOffset = url.searchParams.get('offset') ?? '0';
  const status = url.searchParams.get('status');
  const limit = Number(rawLimit);
  const offset = Number(rawOffset);
  if (
    !/^\d+$/.test(rawLimit) ||
    !/^\d+$/.test(rawOffset) ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    (status !== null && !submissionStatuses.some((value) => value === status))
  )
    return json({ error: '分页或状态参数无效。' }, 400);
  const values = status === null ? [limit + 1, offset] : [status, limit + 1, offset];
  const result = await env.DB.prepare(
    `SELECT ${columns} FROM navigation_submissions ${status === null ? '' : 'WHERE status=? '}ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
  )
    .bind(...values)
    .all();
  return json({
    submissions: result.results.slice(0, limit),
    hasMore: result.results.length > limit,
  });
}

export async function navigationApi(
  request: Request,
  env: NavigationEnv,
  url = new URL(request.url),
): Promise<Response | null> {
  const isCollection = url.pathname === collectionPath;
  if (!isCollection && !url.pathname.startsWith(collectionPath + '/')) return null;
  if (!['GET', 'HEAD'].includes(request.method) && request.headers.get('origin') !== url.origin)
    return json({ error: '无效来源。' }, 403);
  if (isCollection && request.method === 'POST') return submit(request, env);
  if (!(await admin(request, env)))
    return json({ error: '只有站长可以查看和管理网站收件箱。' }, 403);
  if (isCollection)
    return request.method === 'GET' ? list(env, url) : json({ error: 'Method not allowed' }, 405);
  const id = url.pathname.slice(collectionPath.length + 1);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
    return json({ error: '网站编号无效。' }, 400);
  if (!['PATCH', 'DELETE'].includes(request.method))
    return json({ error: 'Method not allowed' }, 405);
  if (request.method === 'DELETE') {
    const deleted = await env.DB.prepare(
      'DELETE FROM navigation_submissions WHERE id=? RETURNING id',
    )
      .bind(id)
      .first();
    return deleted ? json({ ok: true }) : json({ error: '网站投稿不存在。' }, 404);
  }
  const parsed = await readJson(request);
  if (parsed.error) return parsed.error;
  const body = parsed.value;
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length !== 1 ||
    !('status' in body) ||
    !submissionStatuses.some((status) => status === body.status)
  )
    return json({ error: '状态无效。' }, 400);
  const submission = await env.DB.prepare(
    `UPDATE navigation_submissions SET status=? WHERE id=? RETURNING ${columns}`,
  )
    .bind(body.status as string, id)
    .first();
  return submission ? json({ submission }) : json({ error: '网站投稿不存在。' }, 404);
}
