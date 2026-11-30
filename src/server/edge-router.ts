import { runWithCloudflareEnv } from './cloudflare-env.ts';

export interface EdgeRouterEnv {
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

/**
 * Retired portal paths previously hosted on poe2-page before xinfei.li was extracted
 * into the standalone Xinfei-Li/xinfei-portal project and Worker.
 */
export function isRetiredPortalPath(pathname: string): boolean {
  return (
    pathname === '/xinfei' ||
    pathname === '/xinfei/' ||
    pathname === '/portal-assets' ||
    pathname.startsWith('/portal-assets/')
  );
}

/**
 * Main site serves poe2.page only (plus workers.dev and local loopback for dev/testing).
 * Independent hosts such as xinfei.li and unknown hosts must never render a portal or main app here.
 */
export function isAllowedMainHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'poe2.page') return true;
  if (host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]') {
    return true;
  }
  if (host.endsWith('.workers.dev')) return true;
  return false;
}

export async function routeEdgeRequest<Env extends EdgeRouterEnv, Ctx = unknown>(
  request: Request,
  env: Env,
  ctx: Ctx,
  nextHandler: EdgeNextHandler<Env, Ctx>,
): Promise<Response> {
  const url = new URL(request.url);

  if (!isAllowedMainHost(url.hostname)) {
    return new Response('Not found', { status: 404 });
  }

  if (isRetiredPortalPath(url.pathname) || isSeparatedRoute(url.pathname)) {
    return new Response('Not found', { status: 404 });
  }

  return runWithCloudflareEnv(env, () => nextHandler(request, env, ctx));
}
