export const navigationLanguages = ['zh-Hant', 'zh-Hans', 'en', 'all'] as const;
export const submissionStatuses = ['pending', 'reviewed', 'dismissed'] as const;

export interface NavigationSubmissionInput {
  title: string;
  url: string;
  description: string;
  language: (typeof navigationLanguages)[number];
}

/** Validate links without resolving or requesting a user-supplied destination. */
export function publicWebsiteUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  const input = value.trim();
  if (!input || /[\u0000-\u0020\u007f]/u.test(input)) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[')) {
    // Only global unicast IPv6; excludes loopback, mapped IPv4, link-local and private ranges.
    const prefix = Number.parseInt(host.slice(1).split(':')[0], 16);
    if (!(prefix >= 0x2000 && prefix <= 0x3fff) || host.startsWith('[2001:db8:')) return null;
  } else if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0)) ||
      (a === 198 && (b === 18 || b === 19))
    )
      return null;
  } else {
    if (
      !host.includes('.') ||
      host.length > 253 ||
      /(?:^|\.)(localhost|local|internal|lan|home|invalid|test)$/.test(host) ||
      host.split('.').some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    )
      return null;
  }
  url.hostname = host;
  return url.href;
}

export function submissionInput(value: unknown): NavigationSubmissionInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !['title', 'url', 'description', 'language'].includes(key)))
    return null;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = body.description === undefined ? '' : body.description;
  const url = publicWebsiteUrl(body.url);
  if (
    !title ||
    title.length > 60 ||
    /[\u0000-\u001f\u007f]/u.test(title) ||
    typeof description !== 'string' ||
    description.trim().length > 160 ||
    /[\u0000-\u001f\u007f]/u.test(description) ||
    !url ||
    !navigationLanguages.some((language) => language === body.language)
  )
    return null;
  return {
    title,
    url,
    description: description.trim(),
    language: body.language as NavigationSubmissionInput['language'],
  };
}
