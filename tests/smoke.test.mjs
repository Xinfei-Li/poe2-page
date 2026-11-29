import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const script = fileURLToPath(new URL('../scripts/smoke.mjs', import.meta.url));

async function runSmoke(t, overrides = {}) {
  const requests = [];
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    requests.push({ path, method: request.method, cookie: request.headers.cookie });
    const send = (status, value, headers = {}) => {
      const isJson = typeof value !== 'string';
      response.writeHead(status, {
        'Content-Type': isJson ? 'application/json' : 'text/html; charset=utf-8',
        ...headers,
      });
      response.end(isJson ? JSON.stringify(value) : value);
    };
    if (
      ['/_market/index.html', '/market/', '/atlas/', '/poe2_leveling_guide.html'].includes(path)
    ) {
      return send(404, 'Not found');
    }
    if (['/market/navigation-admin', '/market/navigation-admin/', '/admin/'].includes(path)) {
      return send(303, '', { Location: '/admin', 'Cache-Control': 'no-store' });
    }
    if (path === '/admin') {
      return send(303, '', {
        Location: overrides.adminRedirect ?? '/market/login?next=/admin',
        'Cache-Control': 'no-store',
      });
    }
    if (['/market/api/archives', '/market/api/atlas-archives'].includes(path)) {
      return send(200, { archives: [], isAdmin: false });
    }
    if (path === '/market/api/navigation/catalog') {
      return send(200, {
        sites: [{ id: 'sample', title: 'Sample', url: 'https://example.com/', hidden: false }],
      });
    }
    if (path === '/market/api/guestbook') {
      return send(200, {
        messages: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            name: '访客',
            content: '公开留言',
            reply: '站长回复',
            status: overrides.messageStatus ?? 'published',
            ...overrides.messageExtra,
          },
        ],
        hasMore: false,
      });
    }
    if (path === '/market/api/guestbook/admin') {
      return send(overrides.guestbookAdminStatus ?? 403, { error: 'Only administrators' });
    }
    if (/^\/market\/api\/navigation\/(submissions|sites|analytics)$/.test(path)) {
      return send(403, { error: 'Only administrators' });
    }
    if (path.endsWith('.css')) return send(200, 'body {}', { 'Content-Type': 'text/css' });
    if (path.endsWith('.js')) {
      if (path === '/assets/smoke.js') {
        return send(
          200,
          'import("./lazy-page.js");import(\'./single-page.js\');import(`./template-page.js`);import(`./${runtime}.js`);',
          { 'Content-Type': 'application/javascript' },
        );
      }
      if (path === overrides.missingChunk) return send(404, 'Not found');
      if (path === '/assets/template-page.js') {
        return send(200, 'export { page } from "./nested-page.js";', {
          'Content-Type': 'application/javascript',
        });
      }
      return send(200, '', { 'Content-Type': 'application/javascript' });
    }
    if (path.endsWith('.webp')) return send(200, '', { 'Content-Type': 'image/webp' });
    return send(
      200,
      '<!doctype html><link rel="stylesheet" href="/assets/smoke.css"><script src="/assets/smoke.js"></script>',
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const result = await execute(process.execPath, [script, base], { timeout: 15_000 });
    return { ...result, code: 0, requests };
  } catch (error) {
    return { stdout: error.stdout, stderr: error.stderr, code: error.code, requests };
  }
}

test('live smoke only reads public resources and rejects anonymous admin access', async (t) => {
  const result = await runSmoke(t);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(new Set(result.requests.map((request) => request.method)), new Set(['GET']));
  assert.ok(result.requests.every((request) => request.cookie === undefined));
  assert.ok(!result.requests.some((request) => request.path.endsWith('/events')));
  for (const path of [
    '/market/api/guestbook',
    '/market/api/guestbook/admin',
    '/admin',
    '/assets/lazy-page.js',
    '/assets/single-page.js',
    '/assets/template-page.js',
    '/assets/nested-page.js',
  ]) {
    assert.ok(
      result.requests.some((request) => request.path === path),
      path,
    );
  }
  assert.ok(!result.requests.some((request) => request.path.includes('runtime')));
  const summary = JSON.parse(result.stdout);
  assert.equal(summary.publicApis, 2);
  assert.equal(summary.status, 'passed');
});

for (const name of ['lazy-page.js', 'single-page.js', 'template-page.js']) {
  test(`smoke fails when the lazy route module ${name} is missing`, async (t) => {
    const result = await runSmoke(t, { missingChunk: `/assets/${name}` });
    assert.equal(result.code, 1);
    assert.ok(result.stderr.includes(name));
  });
}

for (const status of ['pending', 'hidden']) {
  test(`smoke fails if ${status} guestbook messages become public`, async (t) => {
    const result = await runSmoke(t, { messageStatus: status });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /only approved messages may be public/);
  });
}

test('smoke fails if public messages expose internal deduplication data', async (t) => {
  const result = await runSmoke(t, { messageExtra: { fingerprint: 'private-deduplication-key' } });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /internal guestbook fields must remain private/);
});

test('smoke fails if anonymous visitors can read guestbook moderation', async (t) => {
  const result = await runSmoke(t, { guestbookAdminStatus: 200 });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /anonymous visitors cannot read guestbook moderation/);
});

test('smoke fails if admin login redirects back to an outdated path', async (t) => {
  const result = await runSmoke(t, {
    adminRedirect: '/market/login?next=/market/navigation-admin',
  });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /AssertionError/);
});
