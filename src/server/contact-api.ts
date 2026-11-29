import { jsonResponse, parseTrustedOrigin, readBoundedJson, sha256Base64Url } from './http.ts';
import { publicWebsiteUrl } from './navigation-schema.ts';

export const contactCategories = [
  'bug',
  'share-site',
  'broken-link',
  'suggestion',
  'other',
] as const;
export type ContactCategory = (typeof contactCategories)[number];

export const contactCategoryLabels: Record<ContactCategory, string> = {
  bug: '问题反馈 / Bug',
  'share-site': '分享网站',
  'broken-link': '失效链接反馈',
  suggestion: '功能建议',
  other: '其他联系',
};

export interface ContactSubmission {
  category: ContactCategory;
  message: string;
  websiteUrl?: string;
  websiteName?: string;
  replyEmail?: string;
  turnstileToken: string;
}

export interface RateLimiterBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface SendEmailBinding {
  send(message: unknown): Promise<void>;
}

export interface ContactApiEnv {
  CONTACT_EMAIL?: SendEmailBinding;
  CONTACT_RATE_LIMITER?: RateLimiterBinding;
  CONTACT_TO_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  CONTACT_ALLOWED_ORIGIN?: string;
  TURNSTILE_SECRET_KEY?: string;
}

export interface OutgoingMimeEmail {
  from: string;
  to: string;
  raw: string;
}

export interface ContactApiOptions {
  fetchImpl?: typeof fetch;
  sendEmailImpl?: (email: OutgoingMimeEmail, env: ContactApiEnv) => Promise<void>;
  now?: () => number;
  fallbackLimiter?: InMemoryRateLimiter;
}

const DEFAULT_ALLOWED_ORIGIN = 'https://poe2.page';
const MAX_BODY_BYTES = 16 * 1024;
const MIN_MESSAGE_LENGTH = 10;
const MAX_MESSAGE_LENGTH = 4000;
const MAX_WEBSITE_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_TURNSTILE_TOKEN_LENGTH = 2048;

const allowedPayloadKeys = new Set([
  'category',
  'message',
  'websiteUrl',
  'websiteName',
  'replyEmail',
  'turnstileToken',
  'honeypot',
]);

export class InMemoryRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly limitCount: number;
  private readonly windowMs: number;

  constructor(limitCount = 5, windowMs = 60_000) {
    this.limitCount = limitCount;
    this.windowMs = windowMs;
  }

  check(key: string, nowMs: number): boolean {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.limitCount) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(nowMs);
    this.hits.set(key, recent);
    if (this.hits.size > 500) {
      for (const [k, list] of this.hits.entries()) {
        if (!list.some((ts) => ts > cutoff)) this.hits.delete(k);
      }
    }
    return true;
  }
}

const defaultFallbackLimiter = new InMemoryRateLimiter(5, 60_000);

export function isValidSingleEmail(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_EMAIL_LENGTH) return false;
  if (/[\u0000-\u0020\u007f<>(),;:"\\[\]]/u.test(trimmed)) return false;
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex !== trimmed.lastIndexOf('@')) return false;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1).toLowerCase();
  if (local.length > 64 || domain.length > 253 || !domain.includes('.')) return false;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  const labels = domain.split('.');
  if (labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  return labels[labels.length - 1].length >= 2;
}

function assertSafeHeaderValue(name: string, value: string): string {
  if (/[\r\n\u0000]/u.test(value)) {
    throw new Error(`Unsafe email header value for ${name}`);
  }
  return value;
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function wrapBase64(b64: string, width = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\r\n');
}

function encodeRfc2047Subject(text: string): string {
  return `=?UTF-8?B?${encodeBase64Utf8(text)}?=`;
}

export function buildContactMimeMessage(
  submission: ContactSubmission,
  from: string,
  to: string,
  nowMs: number,
): OutgoingMimeEmail {
  if (!isValidSingleEmail(from) || !isValidSingleEmail(to)) {
    throw new Error('Invalid fixed sender or recipient email configuration.');
  }
  const safeFrom = assertSafeHeaderValue('From', from.trim());
  const safeTo = assertSafeHeaderValue('To', to.trim());
  const categoryLabel = contactCategoryLabels[submission.category];
  const subjectText = `[PoE2.page 联系] ${categoryLabel}`;
  const dateHeader = assertSafeHeaderValue('Date', new Date(nowMs).toUTCString());
  const domainPart = safeFrom.slice(safeFrom.indexOf('@') + 1);
  const messageId = assertSafeHeaderValue(
    'Message-ID',
    `<contact-${crypto.randomUUID()}@${domainPart}>`,
  );

  const headers: string[] = [
    `From: PoE2.page <${safeFrom}>`,
    `To: <${safeTo}>`,
    `Subject: ${assertSafeHeaderValue('Subject', encodeRfc2047Subject(subjectText))}`,
    `Date: ${dateHeader}`,
    `Message-ID: ${messageId}`,
    `X-Contact-Category: ${assertSafeHeaderValue('X-Contact-Category', submission.category)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ];

  if (submission.replyEmail) {
    if (!isValidSingleEmail(submission.replyEmail)) {
      throw new Error('Invalid reply-to email.');
    }
    headers.splice(2, 0, `Reply-To: <${assertSafeHeaderValue('Reply-To', submission.replyEmail)}>`);
  }

  const bodyLines: string[] = [
    `分类：${categoryLabel} (${submission.category})`,
    `提交时间 (UTC)：${new Date(nowMs).toISOString()}`,
  ];
  if (submission.websiteName) bodyLines.push(`网站名称：${submission.websiteName}`);
  if (submission.websiteUrl) bodyLines.push(`网站链接：${submission.websiteUrl}`);
  if (submission.replyEmail) bodyLines.push(`回复邮箱：${submission.replyEmail}`);
  bodyLines.push('', '留言内容：', submission.message);

  const rawBody = wrapBase64(encodeBase64Utf8(bodyLines.join('\n')));
  return {
    from: safeFrom,
    to: safeTo,
    raw: `${headers.join('\r\n')}\r\n\r\n${rawBody}\r\n`,
  };
}

export function validateContactPayload(
  value: unknown,
):
  | { ok: true; data: ContactSubmission }
  | { ok: false; status: number; code: string; message: string } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, status: 400, code: 'INVALID_INPUT', message: '请求数据格式不正确。' };
  }
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !allowedPayloadKeys.has(key))) {
    return { ok: false, status: 400, code: 'INVALID_INPUT', message: '包含不支持的字段。' };
  }

  if (body.honeypot !== undefined) {
    if (typeof body.honeypot !== 'string') {
      return { ok: false, status: 400, code: 'INVALID_INPUT', message: '请求参数格式错误。' };
    }
    if (body.honeypot.trim().length > 0) {
      return { ok: false, status: 400, code: 'SPAM_DETECTED', message: '请求未通过校验。' };
    }
  }

  if (
    typeof body.category !== 'string' ||
    !(contactCategories as readonly string[]).includes(body.category)
  ) {
    return { ok: false, status: 400, code: 'INVALID_CATEGORY', message: '请选择有效的联系分类。' };
  }
  const category = body.category as ContactCategory;

  if (typeof body.message !== 'string') {
    return { ok: false, status: 400, code: 'INVALID_MESSAGE', message: '请填写留言内容。' };
  }
  const normalizedMessage = body.message.replace(/\r\n?/g, '\n').trim();
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(normalizedMessage)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_MESSAGE',
      message: '留言内容包含不支持的控制字符。',
    };
  }
  const messageLength = [...normalizedMessage].length;
  if (messageLength < MIN_MESSAGE_LENGTH || messageLength > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_MESSAGE_LENGTH',
      message: `留言内容需为 ${MIN_MESSAGE_LENGTH}–${MAX_MESSAGE_LENGTH} 个字。`,
    };
  }

  let websiteName: string | undefined;
  if (body.websiteName !== undefined) {
    if (typeof body.websiteName !== 'string') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_WEBSITE_NAME',
        message: '网站名称格式无效。',
      };
    }
    const trimmed = body.websiteName.trim();
    if (trimmed) {
      if ([...trimmed].length > MAX_WEBSITE_NAME_LENGTH || /[\u0000-\u001f\u007f]/u.test(trimmed)) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_WEBSITE_NAME',
          message: `网站名称需在 1–${MAX_WEBSITE_NAME_LENGTH} 字以内且不含换行或控制字符。`,
        };
      }
      websiteName = trimmed;
    }
  }

  let websiteUrl: string | undefined;
  if (body.websiteUrl !== undefined) {
    if (typeof body.websiteUrl !== 'string') {
      return { ok: false, status: 400, code: 'INVALID_WEBSITE_URL', message: '网站链接格式无效。' };
    }
    const trimmed = body.websiteUrl.trim();
    if (trimmed) {
      const validUrl = publicWebsiteUrl(trimmed);
      if (!validUrl) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_WEBSITE_URL',
          message: '请提供有效的公开 http(s) 网站链接。',
        };
      }
      websiteUrl = validUrl;
    }
  }

  if (category === 'share-site' && (!websiteName || !websiteUrl)) {
    return {
      ok: false,
      status: 400,
      code: 'SHARE_SITE_FIELDS_REQUIRED',
      message: '分享网站时必须填写网站名称与有效的 http(s) 链接。',
    };
  }

  let replyEmail: string | undefined;
  if (body.replyEmail !== undefined) {
    if (typeof body.replyEmail !== 'string') {
      return { ok: false, status: 400, code: 'INVALID_REPLY_EMAIL', message: '回复邮箱格式无效。' };
    }
    const trimmed = body.replyEmail.trim();
    if (trimmed) {
      if (!isValidSingleEmail(trimmed)) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_REPLY_EMAIL',
          message: '请填写有效的联系邮箱地址。',
        };
      }
      replyEmail = trimmed;
    }
  }

  if (typeof body.turnstileToken !== 'string') {
    return {
      ok: false,
      status: 400,
      code: 'MISSING_TURNSTILE_TOKEN',
      message: '请先完成人机验证。',
    };
  }
  const turnstileToken = body.turnstileToken.trim();
  if (
    !turnstileToken ||
    turnstileToken.length > MAX_TURNSTILE_TOKEN_LENGTH ||
    /[\u0000-\u001f\u007f]/u.test(turnstileToken)
  ) {
    return {
      ok: false,
      status: 400,
      code: 'MISSING_TURNSTILE_TOKEN',
      message: '人机验证凭证无效，请刷新后重试。',
    };
  }

  return {
    ok: true,
    data: {
      category,
      message: normalizedMessage,
      ...(websiteName ? { websiteName } : {}),
      ...(websiteUrl ? { websiteUrl } : {}),
      ...(replyEmail ? { replyEmail } : {}),
      turnstileToken,
    },
  };
}

export function resolveContactConfig(
  env: ContactApiEnv,
  hasCustomSender: boolean,
):
  | {
      ok: true;
      allowedOrigin: string;
      allowedHostname: string;
      turnstileSecret: string;
      toEmail: string;
      fromEmail: string;
    }
  | { ok: false; missing: string[]; invalid: string[] } {
  const missing: string[] = [];
  const invalid: string[] = [];

  const allowedOrigin = parseTrustedOrigin(env.CONTACT_ALLOWED_ORIGIN, DEFAULT_ALLOWED_ORIGIN);
  if (!allowedOrigin) invalid.push('CONTACT_ALLOWED_ORIGIN');

  const turnstileSecret = (env.TURNSTILE_SECRET_KEY ?? '').trim();
  if (!turnstileSecret) missing.push('TURNSTILE_SECRET_KEY');

  const toEmail = (env.CONTACT_TO_EMAIL ?? '').trim();
  if (!toEmail) missing.push('CONTACT_TO_EMAIL');
  else if (!isValidSingleEmail(toEmail)) invalid.push('CONTACT_TO_EMAIL');

  const fromEmail = (env.CONTACT_FROM_EMAIL ?? '').trim();
  if (!fromEmail) missing.push('CONTACT_FROM_EMAIL');
  else if (!isValidSingleEmail(fromEmail)) invalid.push('CONTACT_FROM_EMAIL');

  if (!hasCustomSender && (!env.CONTACT_EMAIL || typeof env.CONTACT_EMAIL.send !== 'function')) {
    missing.push('CONTACT_EMAIL');
  }

  if (missing.length || invalid.length || !allowedOrigin) {
    return { ok: false, missing, invalid };
  }

  return {
    ok: true,
    allowedOrigin,
    allowedHostname: new URL(allowedOrigin).hostname,
    turnstileSecret,
    toEmail,
    fromEmail,
  };
}

async function sendViaCloudflareEmail(email: OutgoingMimeEmail, env: ContactApiEnv): Promise<void> {
  if (!env.CONTACT_EMAIL || typeof env.CONTACT_EMAIL.send !== 'function') {
    throw new Error('CONTACT_EMAIL binding is unavailable.');
  }
  const specifier = 'cloudflare:email';
  const mod = (await import(/* @vite-ignore */ specifier)) as {
    EmailMessage?: new (from: string, to: string, raw: string) => unknown;
  };
  if (typeof mod?.EmailMessage !== 'function') {
    throw new Error('cloudflare:email EmailMessage runtime is unavailable.');
  }
  const message = new mod.EmailMessage(email.from, email.to, email.raw);
  await env.CONTACT_EMAIL.send(message);
}

async function verifyTurnstile(
  token: string,
  secret: string,
  remoteIp: string | null,
  expectedHostname: string,
  fetchImpl: typeof fetch,
): Promise<'ok' | 'failed' | 'unavailable'> {
  const form = new URLSearchParams({
    secret,
    response: token,
  });
  if (remoteIp) form.set('remoteip', remoteIp);

  let response: Response;
  try {
    response = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      redirect: 'error',
    });
  } catch {
    return 'unavailable';
  }
  if (!response.ok) return 'unavailable';
  let result: Record<string, unknown>;
  try {
    result = (await response.json()) as Record<string, unknown>;
  } catch {
    return 'unavailable';
  }
  if (result.success !== true) return 'failed';
  if (
    typeof result.hostname === 'string' &&
    result.hostname.trim().length > 0 &&
    expectedHostname !== '127.0.0.1' &&
    expectedHostname !== 'localhost' &&
    result.hostname.toLowerCase() !== expectedHostname.toLowerCase()
  ) {
    return 'failed';
  }
  return 'ok';
}

export async function handleContactPost(
  request: Request,
  env: ContactApiEnv,
  options: ContactApiOptions = {},
): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse(
      { ok: false, code: 'METHOD_NOT_ALLOWED', message: '仅支持 POST 请求。' },
      405,
      { Allow: 'POST' },
    );
  }

  const allowedOrigin = parseTrustedOrigin(env.CONTACT_ALLOWED_ORIGIN, DEFAULT_ALLOWED_ORIGIN);
  if (!allowedOrigin) {
    return jsonResponse(
      {
        ok: false,
        code: 'CONTACT_NOT_CONFIGURED',
        message: '联系表单来源配置无效。',
        invalid: ['CONTACT_ALLOWED_ORIGIN'],
      },
      503,
    );
  }

  const origin = request.headers.get('origin');
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (origin !== allowedOrigin) {
    return jsonResponse({ ok: false, code: 'INVALID_ORIGIN', message: '请求来源不受信任。' }, 403);
  }
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return jsonResponse({ ok: false, code: 'INVALID_ORIGIN', message: '跨站请求已被拒绝。' }, 403);
  }

  const nowMs = (options.now ?? Date.now)();
  const clientIp = (request.headers.get('cf-connecting-ip') ?? '').trim();
  const rateKey = `contact:${await sha256Base64Url(clientIp || 'anonymous')}`;
  if (env.CONTACT_RATE_LIMITER && typeof env.CONTACT_RATE_LIMITER.limit === 'function') {
    const outcome = await env.CONTACT_RATE_LIMITER.limit({ key: rateKey });
    if (!outcome.success) {
      return jsonResponse(
        { ok: false, code: 'RATE_LIMITED', message: '提交过于频繁，请 1 分钟后再试。' },
        429,
        { 'Retry-After': '60' },
      );
    }
  } else {
    const limiter = options.fallbackLimiter ?? defaultFallbackLimiter;
    if (!limiter.check(rateKey, nowMs)) {
      return jsonResponse(
        { ok: false, code: 'RATE_LIMITED', message: '提交过于频繁，请 1 分钟后再试。' },
        429,
        { 'Retry-After': '60' },
      );
    }
  }

  const parsedBody = await readBoundedJson(request, MAX_BODY_BYTES);
  if (!parsedBody.ok) {
    return jsonResponse(
      { ok: false, code: parsedBody.code, message: parsedBody.message },
      parsedBody.status,
    );
  }

  const validated = validateContactPayload(parsedBody.value);
  if (!validated.ok) {
    return jsonResponse(
      { ok: false, code: validated.code, message: validated.message },
      validated.status,
    );
  }

  const config = resolveContactConfig(env, typeof options.sendEmailImpl === 'function');
  if (!config.ok) {
    return jsonResponse(
      {
        ok: false,
        code: 'CONTACT_NOT_CONFIGURED',
        message: '联系表单邮件或验证服务尚未配置完成，请改用页面其他方式联系作者。',
        ...(config.missing.length ? { missing: config.missing } : {}),
        ...(config.invalid.length ? { invalid: config.invalid } : {}),
      },
      503,
    );
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const turnstileStatus = await verifyTurnstile(
    validated.data.turnstileToken,
    config.turnstileSecret,
    clientIp || null,
    config.allowedHostname,
    fetchImpl,
  );
  if (turnstileStatus === 'failed') {
    return jsonResponse(
      { ok: false, code: 'TURNSTILE_FAILED', message: '人机验证未通过，请刷新后重试。' },
      403,
    );
  }
  if (turnstileStatus === 'unavailable') {
    return jsonResponse(
      {
        ok: false,
        code: 'TURNSTILE_UNAVAILABLE',
        message: '人机验证服务暂时不可用，请稍后重试。',
      },
      503,
    );
  }

  const mimeEmail = buildContactMimeMessage(
    validated.data,
    config.fromEmail,
    config.toEmail,
    nowMs,
  );

  const sendEmail = options.sendEmailImpl ?? sendViaCloudflareEmail;
  try {
    await sendEmail(mimeEmail, env);
  } catch {
    return jsonResponse(
      {
        ok: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: '消息发送失败，请稍后重试或通过页面其他联系方式联系作者。',
      },
      502,
    );
  }

  return jsonResponse({ ok: true }, 200);
}
