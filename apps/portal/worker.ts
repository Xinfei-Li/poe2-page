import { renderPortalPage } from './page.ts';

interface PortalEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export default {
  async fetch(request: Request, env: PortalEnv): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD' },
      });
    }
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/index.html') {
      return new Response(request.method === 'HEAD' ? null : renderPortalPage(), { headers });
    }
    if (url.pathname === '/portal-assets/portal.css') return env.ASSETS.fetch(request);
    if (url.pathname.startsWith('/portal-assets/')) {
      return new Response('Not found', { status: 404 });
    }
    if (url.pathname === '/robots.txt') {
      return new Response(request.method === 'HEAD' ? null : 'User-agent: *\nAllow: /\n', {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
    // Existing deep bookmarks keep their original tool paths and query parameters.
    url.protocol = 'https:';
    url.hostname = 'poe2.page';
    url.port = '';
    return Response.redirect(url.toString(), 301);
  },
};
