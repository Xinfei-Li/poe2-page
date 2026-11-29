import { resolveCloudflareEnv } from '../../../server/cloudflare-env.ts';
import { handleCmsCallback, type CmsOAuthEnv } from '../../../server/cms-oauth.ts';
import { jsonResponse } from '../../../server/http.ts';

export const prerender = false;

interface RouteContext {
  request: Request;
  locals?: Record<string, unknown>;
}

export async function GET(context: RouteContext): Promise<Response> {
  const env = await resolveCloudflareEnv<CmsOAuthEnv>(context.locals);
  return handleCmsCallback(context.request, env);
}

export async function ALL(): Promise<Response> {
  return jsonResponse(
    { ok: false, code: 'METHOD_NOT_ALLOWED', message: '仅支持 GET 请求。' },
    405,
    { Allow: 'GET' },
  );
}
