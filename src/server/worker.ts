import { handle } from '@astrojs/cloudflare/handler';
import { EmailMessage } from 'cloudflare:email';
import { setEmailMessageConstructor } from './cloudflare-env.ts';
import { routeEdgeRequest, type EdgeRouterEnv } from './edge-router.ts';

setEmailMessageConstructor(EmailMessage);

export default {
  async fetch(request: Request, env: EdgeRouterEnv, ctx: unknown): Promise<Response> {
    return routeEdgeRequest(request, env, ctx, handle);
  },
};
