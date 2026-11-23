import type { WebsiteInput } from './navigation';

export async function submitWebsite(site: WebsiteInput): Promise<void> {
  const response = await fetch('/market/api/navigation/submissions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({
      title: site.title,
      url: site.url,
      description: site.description,
      language: site.language,
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || '暂时无法提交给站长。');
  }
}
