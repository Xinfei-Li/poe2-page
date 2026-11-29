import { resolveCloudflareEnv } from '../../server/cloudflare-env.ts';
import { handleContactPost, type ContactApiEnv } from '../../server/contact-api.ts';
import { jsonResponse } from '../../server/http.ts';

export const prerender = false;

interface RouteContext {
  request: Request;
  locals?: Record<string, unknown>;
}

export async function POST(context: RouteContext): Promise<Response> {
  const env = await resolveCloudflareEnv<ContactApiEnv>(context.locals);
  return handleContactPost(context.request, env);
}

export async function ALL(): Promise<Response> {
  return jsonResponse(
    { ok: false, code: 'METHOD_NOT_ALLOWED', message: '仅支持 POST 请求。' },
    405,
    { Allow: 'POST' },
  );
}
