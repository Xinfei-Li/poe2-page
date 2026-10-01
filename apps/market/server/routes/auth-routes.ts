import { cookie, hash } from '../auth.ts';
import { json } from '../http.ts';
import { login, returnPath } from '../views/login-page.ts';
export async function authRoutes(req: Request, env: any, url: URL): Promise<Response | null> {
  const p = url.pathname;
  if (p === '/market/login') {
    if (req.method === 'GET') return login('', returnPath(url.searchParams.get('next')));
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (!env.ADMIN_PASSWORD) return json({ error: '请先设置 ADMIN_PASSWORD' }, 503);
    const raw = await req.text();
    if (raw.length > 2000) return json({ error: '请求过大' }, 413);
    const ip = await hash(req.headers.get('cf-connecting-ip') || 'local');
    const now = Date.now();
    const a = await env.DB.prepare(
      'INSERT INTO attempts(ip,count,reset) VALUES(?,1,?) ON CONFLICT(ip) DO UPDATE SET count=CASE WHEN reset<=? THEN 1 ELSE count+1 END, reset=CASE WHEN reset<=? THEN excluded.reset ELSE reset END RETURNING count',
    )
      .bind(ip, now + 900000, now, now)
      .first();
    if (a.count > 5) return json({ error: '尝试次数过多，请15分钟后重试' }, 429);
    if (
      (await hash(new URLSearchParams(raw).get('password') || '')) !==
      (await hash(env.ADMIN_PASSWORD))
    )
      return login('密码错误', returnPath(new URLSearchParams(raw).get('next')));
    const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
    await env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(now).run();
    await env.DB.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)')
      .bind(await hash(token), now + 28800000)
      .run();
    await env.DB.prepare('DELETE FROM attempts WHERE ip=? OR reset<=?').bind(ip, now).run();
    return new Response(null, {
      status: 303,
      headers: {
        Location: returnPath(new URLSearchParams(raw).get('next')),
        'Set-Cookie': cookie(token, 28800),
        'Cache-Control': 'no-store',
      },
    });
  }
  if (p === '/market/logout' && req.method === 'POST') {
    const token = req.headers
      .get('cookie')
      ?.match(/(?:^|;\s*)market_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (token)
      await env.DB.prepare('DELETE FROM sessions WHERE token=?')
        .bind(await hash(token))
        .run();
    return new Response(null, {
      status: 303,
      headers: {
        Location: returnPath(url.searchParams.get('next')),
        'Set-Cookie': cookie('', 0),
      },
    });
  }

  return null;
}
