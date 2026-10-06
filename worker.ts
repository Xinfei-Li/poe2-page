import homeWorker from './apps/home/worker.ts';
import { admin } from './apps/market/server/auth.ts';
import marketWorker from './apps/market/server/market-worker.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: unknown;
  ADMIN_PASSWORD?: string;
  APP_ENV?: 'preview';
}

/** Keep public URLs stable while giving each application its own asset namespace. */
async function routeRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname === 'xinfei.li') return homeWorker.fetch(request, env);
  if (url.pathname === '/_market' || url.pathname.startsWith('/_market/')) {
    return new Response('Not found', { status: 404 });
  }
  if (
    ['/admin', '/admin/', '/market/navigation-admin', '/market/navigation-admin/'].includes(
      url.pathname,
    )
  ) {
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
    url.pathname = '/index.html';
    const page = await homeWorker.fetch(new Request(url, request), env);
    const response = new Response(page.body, page);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }
  const isMarket = ['/market', '/atlas'].some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + '/'),
  );
  if (isMarket) {
    return marketWorker.fetch(request, {
      ...env,
      ASSETS: {
        fetch(assetRequest: Request) {
          const assetUrl = new URL(assetRequest.url);
          assetUrl.pathname = '/_market' + assetUrl.pathname;
          return env.ASSETS.fetch(new Request(assetUrl, assetRequest));
        },
      },
    });
  }
  if (url.pathname === '/') url.pathname = '/index.html';
  return homeWorker.fetch(new Request(url, request), env);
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
