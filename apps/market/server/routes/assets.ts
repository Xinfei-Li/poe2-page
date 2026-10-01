import { json } from '../http.ts';
export async function marketAssets(req: Request, env: any, url: URL): Promise<Response> {
  const p = url.pathname;
  if (!['GET', 'HEAD'].includes(req.method)) return json({ error: 'Method not allowed' }, 405);
  if (p === '/market') return Response.redirect(url.origin + '/market/' + url.search, 308);
  if (p === '/market/atlas' || p.startsWith('/market/atlas/')) {
    const suffix = p.slice('/market/atlas'.length) || '/';
    const target = ['/editor', '/editor/', '/index.html'].includes(suffix)
      ? '/atlas/editor/'
      : '/atlas' + suffix;
    return Response.redirect(url.origin + target + url.search, 308);
  }
  if (p === '/atlas') return Response.redirect(url.origin + '/atlas/' + url.search, 308);
  if (p === '/atlas/editor' || p === '/atlas/index.html')
    return Response.redirect(url.origin + '/atlas/editor/' + url.search, 308);
  url.pathname =
    p === '/atlas/editor/'
      ? '/atlas/index.html'
      : ['/atlas/', '/market/', '/market/editor', '/market/editor/'].includes(p)
        ? '/index.html'
        : p.startsWith('/atlas/')
          ? p
          : p.slice('/market'.length);
  const result = await env.ASSETS.fetch(new Request(url, req));
  const headers = new Headers(result.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'same-origin');
  return new Response(result.body, { status: result.status, headers });
}
