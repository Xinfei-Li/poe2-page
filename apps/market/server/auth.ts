export const hash = async (s: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
export const cookie = (token: string, age: number) =>
  `market_session=${token}; Path=/market; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
export async function admin(req: Request, env: any) {
  const token = req.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)market_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return false;
  return !!(await env.DB.prepare('SELECT token FROM sessions WHERE token=? AND expires>?')
    .bind(await hash(token), Date.now())
    .first());
}
