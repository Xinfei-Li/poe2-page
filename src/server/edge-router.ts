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
 * Archived tool paths detached from poe2.page:
 * - poe2-market: /market/*, /_market/*
 * - poe2-atlas: /atlas/*
 * - poe2-leveling-guide: /poe2_*_guide.html, /poe2_*_codex.html
 *
 * No other Worker handles any poe2.page path after the archived sites were unbound.
 * The main site returns 404 for these paths in both production and local development.
 */
export function isSeparatedRoute(pathname: string): boolean {
  if (pathname === '/_market' || pathname.startsWith('/_market/')) return true;
  if (pathname === '/market' || pathname.startsWith('/market/')) return true;
  if (pathname === '/atlas' || pathname.startsWith('/atlas/')) return true;
  if (/^\/poe2_[a-z0-9_]+(?:_guide|_codex)\.html$/i.test(pathname)) return true;
  return false;
}

/**
 * Main site serves poe2.page, with explicit loopback exceptions for local development/testing.
 * Every host outside this allowlist returns 404 before reaching the app.
 */
export function isAllowedMainHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '');
  if (host === 'poe2.page') return true;
  if (host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]') {
    return true;
  }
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

  if (isSeparatedRoute(url.pathname)) {
    return new Response('Not found', { status: 404 });
  }

  return runWithCloudflareEnv(env, () => nextHandler(request, env, ctx));
}
