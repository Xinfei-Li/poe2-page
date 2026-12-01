import {
  constantTimeEqualString,
  fromBase64Url,
  hmacSign,
  hmacVerify,
  jsonResponse,
  parseTrustedOrigin,
  randomBase64Url,
  readCookie,
  sha256Base64Url,
  toBase64Url,
} from './http.ts';

export interface CmsOAuthEnv {
  GITHUB_OAUTH_CLIENT_ID?: string;
  GITHUB_OAUTH_CLIENT_SECRET?: string;
  CMS_ALLOWED_ORIGIN?: string;
  CMS_GITHUB_REPO?: string;
  CMS_GITHUB_SCOPE?: string;
  CMS_OAUTH_COOKIE_SECRET?: string;
}

export interface CmsOAuthConfig {
  clientId: string;
  clientSecret: string;
  cookieSecret: string;
  allowedOrigin: string;
  callbackUrl: string;
  repoOwner: string;
  repoName: string;
  scope: 'public_repo' | 'repo';
  isHttps: boolean;
}

export interface CmsOAuthOptions {
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const DEFAULT_ALLOWED_ORIGIN = 'https://poe2.page';
const DEFAULT_GITHUB_REPO = 'Xinfei-Li/poe2-page';
const DEFAULT_GITHUB_SCOPE = 'public_repo';
const STATE_TTL_MS = 5 * 60 * 1000;
const COOKIE_SIGN_DOMAIN = 'poe2-page-cms-oauth-state-v1';

interface StateCookiePayload {
  v: 1;
  s: string;
  cv: string;
  exp: number;
}

function cookieName(isHttps: boolean): string {
  return isHttps ? '__Secure-cms_oauth_state' : 'cms_oauth_state';
}

function buildStateCookie(value: string, isHttps: boolean, maxAgeSeconds: number): string {
  const parts = [
    `${cookieName(isHttps)}=${value}`,
    'Path=/api/cms/callback',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  return parts.join('; ');
}

export function resolveCmsOAuthConfig(
  env: CmsOAuthEnv,
): { ok: true; config: CmsOAuthConfig } | { ok: false; missing: string[]; invalid: string[] } {
  const missing: string[] = [];
  const invalid: string[] = [];

  const clientId = (env.GITHUB_OAUTH_CLIENT_ID ?? '').trim();
  const clientSecret = (env.GITHUB_OAUTH_CLIENT_SECRET ?? '').trim();
  if (!clientId) missing.push('GITHUB_OAUTH_CLIENT_ID');
  if (!clientSecret) missing.push('GITHUB_OAUTH_CLIENT_SECRET');

  const allowedOrigin = parseTrustedOrigin(env.CMS_ALLOWED_ORIGIN, DEFAULT_ALLOWED_ORIGIN);
  if (!allowedOrigin) invalid.push('CMS_ALLOWED_ORIGIN');

  const repoRaw = (env.CMS_GITHUB_REPO ?? DEFAULT_GITHUB_REPO).trim();
  const repoMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(repoRaw);
  if (!repoMatch) invalid.push('CMS_GITHUB_REPO');

  const scopeRaw = (env.CMS_GITHUB_SCOPE ?? DEFAULT_GITHUB_SCOPE).trim();
  if (scopeRaw !== 'public_repo' && scopeRaw !== 'repo') invalid.push('CMS_GITHUB_SCOPE');

  if (missing.length || invalid.length || !allowedOrigin || !repoMatch) {
    return { ok: false, missing, invalid };
  }

  return {
    ok: true,
    config: {
      clientId,
      clientSecret,
      cookieSecret: (env.CMS_OAUTH_COOKIE_SECRET ?? '').trim() || clientSecret,
      allowedOrigin,
      callbackUrl: `${allowedOrigin}/api/cms/callback`,
      repoOwner: repoMatch[1],
      repoName: repoMatch[2],
      scope: scopeRaw as 'public_repo' | 'repo',
      isHttps: allowedOrigin.startsWith('https://'),
    },
  };
}

function unconfiguredResponse(missing: string[], invalid: string[]): Response {
  return jsonResponse(
    {
      ok: false,
      code: 'CMS_OAUTH_NOT_CONFIGURED',
      message: 'GitHub OAuth 尚未配置完成，请联系站长补齐所需环境变量。',
      ...(missing.length ? { missing } : {}),
      ...(invalid.length ? { invalid } : {}),
    },
    503,
    { 'X-Robots-Tag': 'noindex, nofollow' },
  );
}

async function encodeSignedState(payload: StateCookiePayload, secret: string): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSign(secret, COOKIE_SIGN_DOMAIN, body);
  return `${body}.${sig}`;
}

async function decodeSignedState(
  rawCookie: string | null,
  secret: string,
  nowMs: number,
): Promise<StateCookiePayload | null> {
  if (!rawCookie) return null;
  const dot = rawCookie.indexOf('.');
  if (dot <= 0 || dot !== rawCookie.lastIndexOf('.')) return null;
  const body = rawCookie.slice(0, dot);
  const sig = rawCookie.slice(dot + 1);
  if (!body || !sig) return null;
  const valid = await hmacVerify(secret, COOKIE_SIGN_DOMAIN, body, sig);
  if (!valid) return null;
  const bytes = fromBase64Url(body);
  if (!bytes) return null;
  try {
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Record<
      string,
      unknown
    >;
    if (
      parsed.v !== 1 ||
      typeof parsed.s !== 'string' ||
      parsed.s.length < 16 ||
      typeof parsed.cv !== 'string' ||
      parsed.cv.length < 43 ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= nowMs
    ) {
      return null;
    }
    return {
      v: 1,
      s: parsed.s,
      cv: parsed.cv,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function renderHandshakeHtml(
  targetOrigin: string,
  status: 'success' | 'error',
  payload: { token: string; provider: 'github' } | { message: string },
  httpStatus: number,
  clearCookieHeader: string,
): Response {
  const nonce = randomBase64Url(16);
  const messageString = `authorization:github:${status}:${JSON.stringify(payload)}`;
  const statusText =
    status === 'success'
      ? 'GitHub 登录已验证，正在返回编辑后台…'
      : 'GitHub 登录未完成，此窗口即将关闭。';

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Decap CMS 认证</title>
</head>
<body>
  <p>${statusText}</p>
  <script nonce="${nonce}">
    (function () {
      var targetOrigin = ${safeInlineJson(targetOrigin)};
      var finalMessage = ${safeInlineJson(messageString)};
      if (!window.opener) {
        return;
      }
      function onMessage(event) {
        if (event.origin !== targetOrigin) return;
        if (event.source !== window.opener) return;
        if (event.data !== 'authorizing:github') return;
        window.removeEventListener('message', onMessage, false);
        window.opener.postMessage(finalMessage, targetOrigin);
        window.setTimeout(function () {
          window.close();
        }, 150);
      }
      window.addEventListener('message', onMessage, false);
      window.opener.postMessage('authorizing:github', targetOrigin);
    })();
  </script>
</body>
</html>`;

  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    Pragma: 'no-cache',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    'Set-Cookie': clearCookieHeader,
  });

  return new Response(html, { status: httpStatus, headers });
}

const forbiddenRedirectParams = ['redirect_uri', 'redirect', 'next', 'return_to', 'origin'];

export async function handleCmsAuth(
  request: Request,
  env: CmsOAuthEnv,
  options: CmsOAuthOptions = {},
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse(
      { ok: false, code: 'METHOD_NOT_ALLOWED', message: '仅支持 GET 请求。' },
      405,
      { Allow: 'GET' },
    );
  }

  const resolved = resolveCmsOAuthConfig(env);
  if (!resolved.ok) {
    return unconfiguredResponse(resolved.missing, resolved.invalid);
  }
  const { config } = resolved;

  const url = new URL(request.url);
  if (url.origin !== config.allowedOrigin) {
    return jsonResponse(
      { ok: false, code: 'INVALID_ORIGIN', message: '认证入口域名不受信任。' },
      403,
    );
  }

  const provider = url.searchParams.get('provider');
  if (provider && provider !== 'github') {
    return jsonResponse(
      { ok: false, code: 'UNSUPPORTED_PROVIDER', message: '仅支持 GitHub 认证。' },
      400,
    );
  }

  for (const param of forbiddenRedirectParams) {
    if (url.searchParams.has(param)) {
      return jsonResponse(
        { ok: false, code: 'UNSUPPORTED_REDIRECT_PARAM', message: '不允许自定义重定向参数。' },
        400,
      );
    }
  }

  const referer = request.headers.get('referer');
  if (referer) {
    let refererOrigin = '';
    try {
      refererOrigin = new URL(referer).origin;
    } catch {
      refererOrigin = '';
    }
    if (refererOrigin !== config.allowedOrigin) {
      return jsonResponse(
        { ok: false, code: 'INVALID_REFERER', message: '请求来源不受信任。' },
        403,
      );
    }
  }

  const nowMs = (options.now ?? Date.now)();
  const state = randomBase64Url(32);
  const codeVerifier = randomBase64Url(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const signedCookie = await encodeSignedState(
    {
      v: 1,
      s: state,
      cv: codeVerifier,
      exp: nowMs + STATE_TTL_MS,
    },
    config.cookieSecret,
  );

  const authorizeUrl = new URL('https://github.com/login/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', config.clientId);
  authorizeUrl.searchParams.set('redirect_uri', config.callbackUrl);
  authorizeUrl.searchParams.set('scope', config.scope);
  authorizeUrl.searchParams.set('state', state);
  authorizeUrl.searchParams.set('code_challenge', codeChallenge);
  authorizeUrl.searchParams.set('code_challenge_method', 'S256');

  const headers = new Headers({
    Location: authorizeUrl.toString(),
    'Set-Cookie': buildStateCookie(signedCookie, config.isHttps, Math.floor(STATE_TTL_MS / 1000)),
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  return new Response(null, { status: 302, headers });
}

async function verifyRepositoryEditorAccess(
  accessToken: string,
  config: CmsOAuthConfig,
  fetchImpl: typeof fetch,
): Promise<boolean> {
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(config.repoOwner)}/${encodeURIComponent(config.repoName)}`;
  const response = await fetchImpl(repoUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'poe2-page-decap-cms',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    redirect: 'manual',
  });
  if (!response.ok) return false;
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return false;
  }
  if (!data || typeof data !== 'object') return false;
  const permissions = (data as { permissions?: Record<string, unknown> }).permissions;
  if (!permissions || typeof permissions !== 'object') return false;
  return permissions.push === true || permissions.maintain === true || permissions.admin === true;
}

export async function handleCmsCallback(
  request: Request,
  env: CmsOAuthEnv,
  options: CmsOAuthOptions = {},
): Promise<Response> {
  if (request.method !== 'GET') {
    return jsonResponse(
      { ok: false, code: 'METHOD_NOT_ALLOWED', message: '仅支持 GET 请求。' },
      405,
      { Allow: 'GET' },
    );
  }

  const resolved = resolveCmsOAuthConfig(env);
  if (!resolved.ok) {
    return unconfiguredResponse(resolved.missing, resolved.invalid);
  }
  const { config } = resolved;
  const clearCookie = buildStateCookie('', config.isHttps, 0);

  const url = new URL(request.url);
  if (url.origin !== config.allowedOrigin) {
    return jsonResponse({ ok: false, code: 'INVALID_ORIGIN', message: '回调域名不受信任。' }, 403, {
      'Set-Cookie': clearCookie,
    });
  }

  const oauthError = url.searchParams.get('error');
  if (oauthError) {
    const message =
      oauthError === 'access_denied' ? '已取消 GitHub 授权。' : 'GitHub 授权未完成，请重试。';
    return renderHandshakeHtml(config.allowedOrigin, 'error', { message }, 400, clearCookie);
  }

  const code = (url.searchParams.get('code') ?? '').trim();
  const state = (url.searchParams.get('state') ?? '').trim();
  if (!code || code.length > 512 || !state || state.length > 256) {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: '缺少有效的授权回调参数。' },
      400,
      clearCookie,
    );
  }

  const nowMs = (options.now ?? Date.now)();
  const cookieRaw = readCookie(request, cookieName(config.isHttps));
  const stored = await decodeSignedState(cookieRaw, config.cookieSecret, nowMs);
  if (!stored || !constantTimeEqualString(stored.s, state)) {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: '授权状态校验失败或已过期，请重新发起登录。' },
      400,
      clearCookie,
    );
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  let tokenResponse: Response;
  try {
    tokenResponse = await fetchImpl('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'poe2-page-decap-cms',
      },
      body: JSON.stringify({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        redirect_uri: config.callbackUrl,
        code_verifier: stored.cv,
      }),
      redirect: 'manual',
    });
  } catch {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: '无法连接 GitHub 授权服务，请稍后重试。' },
      502,
      clearCookie,
    );
  }

  if (!tokenResponse.ok) {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: 'GitHub 令牌交换失败，请重新登录。' },
      502,
      clearCookie,
    );
  }

  let tokenData: Record<string, unknown>;
  try {
    tokenData = (await tokenResponse.json()) as Record<string, unknown>;
  } catch {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: 'GitHub 返回了无效响应。' },
      502,
      clearCookie,
    );
  }

  const accessToken =
    typeof tokenData.access_token === 'string' ? tokenData.access_token.trim() : '';
  if (!accessToken || tokenData.error) {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: 'GitHub 授权码无效或已过期，请重新登录。' },
      401,
      clearCookie,
    );
  }

  let canEditRepo = false;
  try {
    canEditRepo = await verifyRepositoryEditorAccess(accessToken, config, fetchImpl);
  } catch {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: '无法校验仓库编辑权限，请稍后重试。' },
      502,
      clearCookie,
    );
  }

  if (!canEditRepo) {
    return renderHandshakeHtml(
      config.allowedOrigin,
      'error',
      { message: '当前 GitHub 账号没有该仓库的编辑权限。' },
      403,
      clearCookie,
    );
  }

  return renderHandshakeHtml(
    config.allowedOrigin,
    'success',
    { token: accessToken, provider: 'github' },
    200,
    clearCookie,
  );
}
