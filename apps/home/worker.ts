import { homeAdminPage, type HomePageEnv } from './server/admin-page.ts';
import { homeApi } from './server/api-router.ts';
import { authRoutes } from './server/auth-routes.ts';
import { json } from './server/http.ts';

export { isHomeAdminPath } from './server/admin-page.ts';

interface HomeWorkerEnv extends HomePageEnv {
  ADMIN_PASSWORD?: string;
}

export default {
  async fetch(request: Request, env: HomeWorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const p = url.pathname;
    if (
      p === '/login' ||
      p === '/logout' ||
      p === '/market/login' ||
      p === '/market/logout' ||
      p.startsWith('/market/api/navigation') ||
      p.startsWith('/market/api/guestbook')
    ) {
      try {
        if (
          !['GET', 'HEAD'].includes(request.method) &&
          request.headers.get('origin') !== url.origin
        )
          return json({ error: '无效来源' }, 403);
        const authResponse = await authRoutes(request, env, url);
        if (authResponse) return authResponse;
        const apiResponse = await homeApi(request, env as any, url);
        if (apiResponse) return apiResponse;
      } catch {
        return json({ error: '服务暂时不可用，请稍后重试。' }, 503);
      }
      return new Response('Not found', { status: 404 });
    }
    const adminResponse = await homeAdminPage(request, env, url);
    if (adminResponse) return adminResponse;
    if (p === '/') {
      url.pathname = '/index.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
