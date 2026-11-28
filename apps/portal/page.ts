import { portalLinks } from './links.ts';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderPortalPage(): string {
  const links = portalLinks
    .map(
      ({ label, href }) =>
        `<a class="portal-link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <title>xinfei.li</title>
    <link rel="stylesheet" href="/portal-assets/portal.css" />
  </head>
  <body>
    <main class="portal" aria-label="网站导航">
      ${links}
    </main>
  </body>
</html>`;
}
