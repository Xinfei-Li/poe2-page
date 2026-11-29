/**
 * Resolve Cloudflare Workers bindings across Astro/Cloudflare adapter versions:
 * - Astro 6/7 (@astrojs/cloudflare v13/v14): native `cloudflare:workers` module `env`
 * - Astro 5 (@astrojs/cloudflare v12): `context.locals.runtime.env`
 */
export async function resolveCloudflareEnv<T extends object>(
  locals?: Record<string, unknown>,
): Promise<T> {
  const runtimeEnv = (locals?.runtime as { env?: T } | undefined)?.env;
  if (runtimeEnv && typeof runtimeEnv === 'object') {
    return runtimeEnv;
  }
  try {
    const specifier = 'cloudflare:workers';
    const mod = (await import(/* @vite-ignore */ specifier)) as { env?: T };
    if (mod?.env && typeof mod.env === 'object') {
      return mod.env;
    }
  } catch {
    // Outside Cloudflare workerd (e.g., Node unit tests), callers inject env directly.
  }
  return {} as T;
}
