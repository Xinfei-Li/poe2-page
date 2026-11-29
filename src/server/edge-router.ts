import { runWithCloudflareEnv } from './cloudflare-env.ts';
import { handlePortalRequest } from './portal.ts';

export interface EdgeRouterEnv {
  LOCAL_PORTAL?: '1';
  [key: string]: unknown;
}

export type EdgeNextHandler<Env = EdgeRouterEnv, Ctx = unknown> = (
  request: Request,
  env: Env,
  ctx: Ctx,
) => Promise<Response> | Response;

/**
 * Scheme A separated tool routes mounted by independent Cloudflare Workers on poe2.page:
 * - poe2-market: /market/*, /_market/*
 * - poe2-atlas: /atlas/*
 * - poe2-leveling-guide: /poe2_*_guide.html, /poe2_*_codex.html
 *
 * In production Cloudflare Worker Routes intercept these paths before poe2-page.
 * Returning 404 here keeps local dev and fallback behavior strictly isolated.
 */
export function isSeparatedRoute(pathname: string): boolean {
  if (pathname === '/_market' || pathname.startsWith('/_market/')) return true;
  if (pathname === '/market' || pathname.startsWith('/market/')) return true;
  if (pathname === '/atlas' || pathname.startsWith('/atlas/')) return true;
  if (/^\/poe2_[a-z0-9_]+(?:_guide|_codex)\.html$/i.test(pathname)) return true;
  return false;
}

export async function routeEdgeRequest<Env extends EdgeRouterEnv, Ctx = unknown>(
  request: Request,
  env: Env,
  ctx: Ctx,
  nextHandler: EdgeNextHandler<Env, Ctx>,
): Promise<Response> {
  const url = new URL(request.url);

  if (url.hostname === 'xinfei.li' || url.pathname.startsWith('/portal-assets/')) {
    return handlePortalRequest(request);
  }

  if (url.pathname === '/xinfei' || url.pathname === '/xinfei/') {
    if (env.LOCAL_PORTAL !== '1') {
      return new Response('Not found', { status: 404 });
    }
    url.pathname = '/';
    return handlePortalRequest(new Request(url, request));
  }

  if (isSeparatedRoute(url.pathname)) {
    return new Response('Not found', { status: 404 });
  }

  return runWithCloudflareEnv(env, () => nextHandler(request, env, ctx));
}
