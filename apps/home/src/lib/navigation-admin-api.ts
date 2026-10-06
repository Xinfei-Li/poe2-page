export type SubmissionStatus = 'pending' | 'reviewed' | 'dismissed';
export type SubmissionFilter = SubmissionStatus | 'all';

export interface NavigationSubmission {
  id: string;
  title: string;
  url: string;
  description: string;
  language: 'zh-Hant' | 'zh-Hans' | 'en' | 'all';
  status: SubmissionStatus;
  createdAt: number;
}

export interface SubmissionPage {
  submissions: NavigationSubmission[];
  hasMore: boolean;
}

export const SUBMISSION_PAGE_SIZE = 50;
const endpoint = '/market/api/navigation/submissions';

export class NavigationAdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'NavigationAdminError';
  }
}

async function request(path: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', ...options.headers },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
    const message =
      typeof body?.error === 'string' ? body.error : `请求失败（${response.status}），请稍后重试。`;
    throw new NavigationAdminError(message, response.status);
  }
  return response;
}

export async function listNavigationSubmissions(
  filter: SubmissionFilter,
  offset: number,
  signal: AbortSignal,
): Promise<SubmissionPage> {
  const query = new URLSearchParams({
    limit: String(SUBMISSION_PAGE_SIZE),
    offset: String(offset),
  });
  if (filter !== 'all') query.set('status', filter);
  const response = await request(`${endpoint}?${query}`, { signal });
  return (await response.json()) as SubmissionPage;
}

export async function updateNavigationSubmission(
  id: string,
  status: SubmissionStatus,
): Promise<void> {
  await request(`${endpoint}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export async function deleteNavigationSubmission(id: string): Promise<void> {
  await request(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function safeSubmissionUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
