import homeWorker from './apps/home/worker.ts';
import portalWorker from './apps/portal/worker.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: unknown;
  ADMIN_PASSWORD?: string;
  LOCAL_PORTAL?: '1';
}

function isSeparatedRoute(pathname: string): boolean {
  if (pathname === '/_market' || pathname.startsWith('/_market/')) return true;
  if (pathname === '/market' || pathname.startsWith('/market/')) return true;
  if (pathname === '/atlas' || pathname.startsWith('/atlas/')) return true;
  if (/^\/poe2_[a-z0-9_]+(?:_guide|_codex)\.html$/i.test(pathname)) return true;
  return false;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === 'xinfei.li' || url.pathname.startsWith('/portal-assets/')) {
      return portalWorker.fetch(request, env);
    }
    if (url.pathname === '/xinfei' || url.pathname === '/xinfei/') {
      if (env.LOCAL_PORTAL !== '1') return new Response('Not found', { status: 404 });
      url.pathname = '/';
      return portalWorker.fetch(new Request(url, request), env);
    }
    if (isSeparatedRoute(url.pathname)) {
      return new Response('Not found', { status: 404 });
    }
    return homeWorker.fetch(request, env);
  },
};
