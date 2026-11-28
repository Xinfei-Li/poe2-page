import homeWorker, { isHomeAdminPath } from './apps/home/worker.ts';
import marketWorker from './apps/market/server/market-worker.ts';
import portalWorker from './apps/portal/worker.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  DB: unknown;
  ADMIN_PASSWORD?: string;
  APP_ENV?: 'preview';
}

/** Keep public URLs stable while giving each application its own asset namespace. */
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
  if (url.pathname === '/_market' || url.pathname.startsWith('/_market/')) {
    return new Response('Not found', { status: 404 });
  }
  if (isHomeAdminPath(url.pathname)) return homeWorker.fetch(request, env);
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
