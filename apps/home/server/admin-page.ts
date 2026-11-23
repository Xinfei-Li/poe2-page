import { admin } from '../../market/server/auth.ts';

export interface HomePageEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB?: unknown;
}

const adminPaths = new Set([
  '/admin',
  '/admin/',
  '/market/navigation-admin',
  '/market/navigation-admin/',
]);

/** Legacy admin URLs belong to home even though they use the market prefix. */
export function isHomeAdminPath(pathname: string): boolean {
  return adminPaths.has(pathname);
}

/** Protect the application document itself, independently of each API's authorization. */
export async function homeAdminPage(
  request: Request,
  env: HomePageEnv,
  url = new URL(request.url),
): Promise<Response | null> {
  if (!isHomeAdminPath(url.pathname)) return null;
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  if (!['GET', 'HEAD'].includes(request.method)) {
    headers.set('Allow', 'GET, HEAD');
    return new Response('Method not allowed', { status: 405, headers });
  }
  if (url.pathname !== '/admin') {
    headers.set('Location', '/admin');
    return new Response(null, { status: 303, headers });
  }
  let isAdmin = false;
  try {
    isAdmin = await admin(request, env);
  } catch {
    return new Response('服务暂时不可用，请稍后重试。', { status: 503, headers });
  }
  if (!isAdmin) {
    headers.set('Location', '/market/login?next=/admin');
    return new Response(null, { status: 303, headers });
  }
  const assetUrl = new URL(url);
  assetUrl.pathname = '/index.html';
  const page = await env.ASSETS.fetch(new Request(assetUrl, request));
  const response = new Response(page.body, page);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}
