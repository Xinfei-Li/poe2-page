interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const OLD_HOST = 'xinfei.li';
const NEW_HOST = 'poe2.page';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === OLD_HOST) {
      url.protocol = 'https:';
      url.hostname = NEW_HOST;
      url.port = '';
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  },
};
