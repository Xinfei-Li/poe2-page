import { guestbookApi } from './guestbook-api.ts';
import { navigationAnalyticsApi } from './navigation-analytics.ts';
import { navigationApi } from './navigation-api.ts';
import { navigationCatalogApi } from './navigation-catalog-api.ts';

type HomeApiEnv = Parameters<typeof navigationApi>[1] &
  Parameters<typeof navigationCatalogApi>[1] &
  Parameters<typeof navigationAnalyticsApi>[1] &
  Parameters<typeof guestbookApi>[1];

const handlers = [navigationApi, navigationCatalogApi, navigationAnalyticsApi, guestbookApi];

/**
 * Home owns these APIs; their existing /market/api URLs remain a public contract.
 * Each business handler retains its own origin, method and permission checks.
 * Unmatched requests continue through the host application's remaining routes.
 */
export async function homeApi(
  request: Request,
  env: HomeApiEnv,
  url = new URL(request.url),
): Promise<Response | null> {
  for (const handler of handlers) {
    const response = await handler(request, env, url);
    if (response) return response;
  }
  return null;
}
