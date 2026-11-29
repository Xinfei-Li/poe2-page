export const portalLinks = [
  { label: 'PoE2.page', href: 'https://poe2.page/' },
  { label: '市集存档', href: 'https://poe2.page/market/' },
  { label: '异界天赋', href: 'https://poe2.page/atlas/' },
  { label: '开荒指南', href: 'https://poe2.page/poe2_leveling_guide.html' },
] as const;

export const portalStylesheet = `:root {
  color-scheme: dark;
  font-family:
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;
  background: #101214;
  color: #f1eadb;
}

* {
  box-sizing: border-box;
}

body {
  display: grid;
  min-height: 100vh;
  min-height: 100svh;
  margin: 0;
  padding: 32px 20px;
  place-items: center;
  background:
    radial-gradient(ellipse at 25% 25%, #51433129, transparent 60%),
    radial-gradient(ellipse at 80% 80%, #293b3b38, transparent 55%), #101214;
}

.portal {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  width: min(100%, 660px);
}

.portal-link {
  display: grid;
  min-height: 132px;
  padding: 24px;
  place-items: center;
  border: 1px solid #a9956c66;
  border-radius: 12px;
  background: linear-gradient(135deg, #2d2c2780, #151b1c99);
  box-shadow: 0 12px 32px #0000001f;
  color: inherit;
  font-size: clamp(1.125rem, 3vw, 1.375rem);
  font-weight: 500;
  line-height: 1.5;
  text-align: center;
  text-decoration: none;
  overflow-wrap: anywhere;
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  transition:
    background-color 160ms ease,
    border-color 160ms ease,
    transform 160ms ease;
}

@media (hover: hover) {
  .portal-link:hover {
    transform: translateY(-2px);
    border-color: #cdb680;
    background-color: #cdb6800d;
  }
}

.portal-link:focus-visible {
  outline: 3px solid #ead6a4;
  outline-offset: 5px;
}

.portal-link:active {
  border-color: #ead6a4;
  background-color: #cdb68014;
}

@media (max-width: 480px) {
  .portal {
    grid-template-columns: 1fr;
    gap: 14px;
    max-width: 340px;
  }

  .portal-link {
    min-height: 100px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .portal-link {
    transition: none;
  }

  .portal-link:hover {
    transform: none;
  }
}
`;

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

const htmlHeaders = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const cssHeaders = {
  'Content-Type': 'text/css; charset=utf-8',
  'Cache-Control': 'public, max-age=3600',
  'X-Content-Type-Options': 'nosniff',
};

export function handlePortalRequest(request: Request): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', {
      status: 405,
      headers: { Allow: 'GET, HEAD' },
    });
  }

  const url = new URL(request.url);
  if (url.pathname === '/' || url.pathname === '/index.html') {
    return new Response(request.method === 'HEAD' ? null : renderPortalPage(), {
      headers: htmlHeaders,
    });
  }

  if (url.pathname === '/portal-assets/portal.css') {
    return new Response(request.method === 'HEAD' ? null : portalStylesheet, {
      headers: cssHeaders,
    });
  }

  if (url.pathname.startsWith('/portal-assets/')) {
    return new Response('Not found', { status: 404 });
  }

  if (url.pathname === '/robots.txt') {
    return new Response(request.method === 'HEAD' ? null : 'User-agent: *\nAllow: /\n', {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  // Existing deep bookmarks keep their original tool paths and query parameters.
  url.protocol = 'https:';
  url.hostname = 'poe2.page';
  url.port = '';
  return Response.redirect(url.toString(), 301);
}
