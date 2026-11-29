import { handle } from '@astrojs/cloudflare/handler';
import { routeEdgeRequest, type EdgeRouterEnv } from './edge-router.ts';

export default {
  async fetch(request: Request, env: EdgeRouterEnv, ctx: unknown): Promise<Response> {
    return routeEdgeRequest(request, env, ctx, handle);
  },
};
