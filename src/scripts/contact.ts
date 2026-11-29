import { CONTACT_CATEGORIES, type ContactCategory, type ContactPayload } from './types.ts';
import { publicWebsiteUrl } from './preferences.ts';

const VALID_CATEGORIES = new Set<string>(CONTACT_CATEGORIES.map((c) => c.id));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface ContactFormDraft {
  category: string;
  message: string;
  websiteName?: string;
  websiteUrl?: string;
  replyEmail?: string;
  turnstileToken?: string;
  honeypot?: string;
}

export type ContactValidationResult =
  | { ok: true; payload: ContactPayload }
  | { ok: false; message: string };

export function validateContactDraft(
  draft: ContactFormDraft,
  requireTurnstile = true,
): ContactValidationResult {
  if (!VALID_CATEGORIES.has(draft.category)) {
    return { ok: false, message: '请选择有效的问题分类。' };
  }
  const category = draft.category as ContactCategory;
  const message = (draft.message ?? '').trim();
  if (message.length < 10) {
    return { ok: false, message: '留言内容至少需要 10 个字。' };
  }
  if (message.length > 4000) {
    return { ok: false, message: '留言内容不能超过 4000 个字。' };
  }

  let websiteName: string | undefined;
  let websiteUrl: string | undefined;
  if (category === 'share-site' || draft.websiteName?.trim() || draft.websiteUrl?.trim()) {
    const rawName = (draft.websiteName ?? '').trim();
    const rawUrl = (draft.websiteUrl ?? '').trim();
    if (category === 'share-site') {
      if (!rawName || rawName.length > 60) {
        return { ok: false, message: '分享网站时请填写 1–60 字的网站名称。' };
      }
      const checkedUrl = publicWebsiteUrl(rawUrl);
      if (!checkedUrl) {
        return { ok: false, message: '分享网站时请填写有效的公开 http/https 网址。' };
      }
      websiteName = rawName;
      websiteUrl = checkedUrl;
    } else {
      if (rawName) websiteName = rawName.slice(0, 60);
      if (rawUrl) {
        const checkedUrl = publicWebsiteUrl(rawUrl);
        if (!checkedUrl) {
          return { ok: false, message: '所填网站链接必须是有效的公开 http/https 网址。' };
        }
        websiteUrl = checkedUrl;
      }
    }
  }

  let replyEmail: string | undefined;
  const rawEmail = (draft.replyEmail ?? '').trim();
  if (rawEmail) {
    if (rawEmail.length > 160 || !EMAIL_RE.test(rawEmail)) {
      return { ok: false, message: '回信邮箱格式不正确，留空也可直接提交。' };
    }
    replyEmail = rawEmail;
  }

  const turnstileToken = (draft.turnstileToken ?? '').trim();
  if (requireTurnstile && !turnstileToken) {
    return { ok: false, message: '请先完成人机验证后再提交。' };
  }

  return {
    ok: true,
    payload: {
      category,
      message,
      ...(websiteName ? { websiteName } : {}),
      ...(websiteUrl ? { websiteUrl } : {}),
      ...(replyEmail ? { replyEmail } : {}),
      turnstileToken,
      ...(draft.honeypot ? { honeypot: draft.honeypot } : {}),
    },
  };
}

export type ContactSubmitResult =
  | { ok: true }
  | { ok: false; status: number; code: string; message: string; retryAfter?: number };

export async function submitContact(
  payload: ContactPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<ContactSubmitResult> {
  try {
    const response = await fetchImpl('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    let data: { ok?: boolean; code?: string; message?: string } | null = null;
    try {
      data = (await response.json()) as { ok?: boolean; code?: string; message?: string };
    } catch {
      data = null;
    }

    if (response.status === 200 && data?.ok === true) {
      return { ok: true };
    }

    if (response.status === 429) {
      const retryRaw = Number(response.headers.get('Retry-After') ?? '');
      const retryAfter = Number.isFinite(retryRaw) && retryRaw > 0 ? retryRaw : undefined;
      return {
        ok: false,
        status: 429,
        code: data?.code || 'RATE_LIMITED',
        message:
          data?.message ||
          (retryAfter
            ? `提交过于频繁，请约 ${Math.ceil(retryAfter / 60)} 分钟后再试。`
            : '提交过于频繁，请稍后再试。'),
        retryAfter,
      };
    }

    return {
      ok: false,
      status: response.status,
      code: data?.code || 'REQUEST_FAILED',
      message:
        data?.message || `提交失败（HTTP ${response.status}），请稍后重试或通过邮件/B站联系。`,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      message: '网络连接失败，未能送达，请稍后重试或通过邮件/B站联系。',
    };
  }
}
