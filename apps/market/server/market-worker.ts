import { fallbackDictionary } from '../src/data/trade-dictionary.ts';
import { navigationApi } from '../../home/server/navigation-api.ts';
import { navigationCatalogApi } from '../../home/server/navigation-catalog-api.ts';
import { navigationAnalyticsApi } from '../../home/server/navigation-analytics.ts';
import { guestbookApi } from '../../home/server/guestbook-api.ts';
import { atlasApi } from '../src/lib/atlas-api.ts';
import { admin } from './auth.ts';
import { json } from './http.ts';
import { marketAssets } from './routes/assets.ts';
import { authRoutes } from './routes/auth-routes.ts';
import { marketApi } from './routes/market-api.ts';
export default {
  async fetch(req: Request, env: any): Promise<Response> {
    const url = new URL(req.url),
      p = url.pathname;
    if (p != '/market' && !p.startsWith('/market/') && p != '/atlas' && !p.startsWith('/atlas/'))
      return new Response('Not found', { status: 404 });
    try {
      if (p === '/market/api/trade-stats' && req.method === 'GET')
        return json({
          names: fallbackDictionary,
          source: 'uploaded',
          count: Object.keys(fallbackDictionary).length,
        });
      if (!['GET', 'HEAD'].includes(req.method) && req.headers.get('origin') !== url.origin)
        return json({ error: '无效来源' }, 403);
      const authResponse = await authRoutes(req, env, url);
      if (authResponse) return authResponse;
      const navigationResponse = await navigationApi(req, env, url);
      if (navigationResponse) return navigationResponse;
      const catalogResponse = await navigationCatalogApi(req, env, url);
      if (catalogResponse) return catalogResponse;
      const analyticsResponse = await navigationAnalyticsApi(req, env, url);
      if (analyticsResponse) return analyticsResponse;
      const guestbookResponse = await guestbookApi(req, env, url);
      if (guestbookResponse) return guestbookResponse;
      if (
        p === '/market/api/atlas-directory-groups' ||
        p === '/market/api/atlas-archives' ||
        p.startsWith('/market/api/atlas-archives/')
      )
        return await atlasApi(req, env, await admin(req, env));
      const apiResponse = await marketApi(req, env, url);
      if (apiResponse) return apiResponse;
      return await marketAssets(req, env, url);
    } catch {
      return json({ error: '服务暂时不可用，请导出本地备份并稍后重试。' }, 503);
    }
  },
};
