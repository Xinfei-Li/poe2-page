import homeWorker, { isHomeAdminPath } from './apps/home/worker.ts';
import portalWorker from './apps/portal/worker.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: unknown;
  ADMIN_PASSWORD?: string;
  APP_ENV?: 'preview';
}

function isSeparatedRoute(pathname: string): boolean {
  if (pathname === '/_market' || pathname.startsWith('/_market/')) return true;
  if (pathname === '/atlas' || pathname.startsWith('/atlas/')) return true;
  if (/^\/poe2_[a-z0-9_]+(?:_guide|_codex)\.html$/i.test(pathname)) return true;
  if (pathname === '/market' || pathname.startsWith('/market/')) {
    const allowed =
      isHomeAdminPath(pathname) ||
      pathname === '/market/login' ||
      pathname === '/market/logout' ||
      pathname.startsWith('/market/api/navigation') ||
      pathname.startsWith('/market/api/guestbook');
    return !allowed;
  }
  return false;
}

async function routeRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname === 'xinfei.li' || url.pathname.startsWith('/portal-assets/')) {
    return portalWorker.fetch(request, env);
  }
  if (url.pathname === '/xinfei' || url.pathname === '/xinfei/') {
    if (env.APP_ENV !== 'preview') return new Response('Not found', { status: 404 });
    url.pathname = '/';
    return portalWorker.fetch(new Request(url, request), env);
  }
  if (isSeparatedRoute(url.pathname)) {
    return new Response('Not found', { status: 404 });
  }
  return homeWorker.fetch(request, env);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const isPreview = env.APP_ENV === 'preview';
    const response =
      isPreview && new URL(request.url).pathname === '/robots.txt'
        ? new Response('User-agent: *\nDisallow: /\n', {
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        : await routeRequest(request, env);
    if (!isPreview) return response;
    const previewResponse = new Response(response.body, response);
    previewResponse.headers.set('X-Robots-Tag', 'noindex, nofollow');
    previewResponse.headers.set('X-Poe2-Environment', 'preview');
    return previewResponse;
  },
};
