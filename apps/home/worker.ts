import { homeAdminPage, type HomePageEnv } from './server/admin-page.ts';

export { isHomeAdminPath } from './server/admin-page.ts';

const OLD_HOST = 'xinfei.li';
const NEW_HOST = 'poe2.page';

export default {
  async fetch(request: Request, env: HomePageEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === OLD_HOST) {
      url.protocol = 'https:';
      url.hostname = NEW_HOST;
      url.port = '';
      return Response.redirect(url.toString(), 301);
    }
    const adminResponse = await homeAdminPage(request, env, url);
    if (adminResponse) return adminResponse;
    if (url.pathname === '/') {
      url.pathname = '/index.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
