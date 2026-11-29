import { AsyncLocalStorage } from 'node:async_hooks';

export type EmailMessageConstructor = new (from: string, to: string, raw: string) => unknown;

const requestEnvStorage = new AsyncLocalStorage<Record<string, unknown>>();
let registeredEmailMessageCtor: EmailMessageConstructor | null = null;

export function setEmailMessageConstructor(ctor: EmailMessageConstructor): void {
  registeredEmailMessageCtor = ctor;
}

export function getEmailMessageConstructor(): EmailMessageConstructor | null {
  return registeredEmailMessageCtor;
}

/**
 * Bind the active Cloudflare Worker `env` to the current async execution context.
 * Invoked by `routeEdgeRequest` in `src/server/worker.ts` before delegating to Astro.
 */
export function runWithCloudflareEnv<R>(env: Record<string, unknown>, fn: () => R): R {
  return requestEnvStorage.run(env, fn);
}

/**
 * Resolve Cloudflare Workers bindings for Astro API routes.
 * Prefers the per-request AsyncLocalStorage env injected by `src/server/worker.ts`,
 * falling back to `cloudflare:workers` when invoked outside the custom Worker wrapper.
 */
export async function resolveCloudflareEnv<T extends object>(): Promise<T> {
  const bound = requestEnvStorage.getStore();
  if (bound && typeof bound === 'object') {
    return bound as T;
  }
  try {
    const specifier = 'cloudflare:workers';
    const mod = (await import(/* @vite-ignore */ specifier)) as { env?: T };
    if (mod?.env && typeof mod.env === 'object') {
      return mod.env;
    }
  } catch {
    // Outside Cloudflare workerd (e.g. Node unit tests), callers inject env directly.
  }
  return {} as T;
}
