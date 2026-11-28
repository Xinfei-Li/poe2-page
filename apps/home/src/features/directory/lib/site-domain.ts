export function siteDomain(url: string): string {
  return url.startsWith('/') ? 'poe2.page' : new URL(url).hostname.replace(/^www\./, '');
}
