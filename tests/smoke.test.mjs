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

    if (['/market/', '/atlas/', '/poe2_leveling_guide.html'].includes(path)) {
      return send(404, 'Not found');
    }
    if (path === '/xinfei/' || path === '/portal-assets/portal.css') {
      return send(overrides.portalStatus ?? 404, 'Not found');
    }
    if (path === '/api/guestbook' || path === '/api/guestbook/admin') {
      return send(overrides.guestbookStatus ?? 404, 'Not found');
    }
    if (path === '/api/contact') {
      return send(overrides.contactGetStatus ?? 405, {
        ok: false,
        code: 'METHOD_NOT_ALLOWED',
        message: '仅支持 POST 请求。',
      });
    }
    if (path === '/api/cms/auth') {
      if (overrides.cmsAuthConfigured) {
        return send(302, '', {
          Location:
            'https://github.com/login/oauth/authorize?client_id=abc&code_challenge_method=S256',
        });
      }
      return send(overrides.cmsAuthStatus ?? 503, {
        ok: false,
        code: 'CMS_OAUTH_NOT_CONFIGURED',
        message: 'GitHub OAuth 尚未配置完成。',
      });
    }
    if (path === '/admin/config.yml') {
      return send(
        200,
        overrides.cmsConfig ?? 'backend:\n  name: github\n  repo: Xinfei-Li/poe2-page\n',
        { 'Content-Type': 'text/yaml; charset=utf-8' },
      );
    }
    if (path === '/admin/') {
      return send(200, '<!doctype html><title>CMS</title>');
    }
    if (path.endsWith('.css')) return send(200, 'body {}', { 'Content-Type': 'text/css' });
    if (path.endsWith('.js')) {
      if (path === '/assets/smoke.js') {
        return send(200, 'import("./chunk.js");', { 'Content-Type': 'application/javascript' });
      }
      if (path === overrides.missingChunk) return send(404, 'Not found');
      return send(200, '', { 'Content-Type': 'application/javascript' });
    }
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

test('live smoke verifies Astro pages, Decap config, private contact 405, retired guestbook/portal 404, and OAuth status', async (t) => {
  const result = await runSmoke(t);
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(new Set(result.requests.map((req) => req.method)), new Set(['GET']));
  assert.ok(result.requests.every((req) => req.cookie === undefined));
  const summary = JSON.parse(result.stdout);
  assert.equal(summary.status, 'passed');
  assert.equal(summary.cmsAuthStatus, 503);

  const configured = await runSmoke(t, { cmsAuthConfigured: true });
  assert.equal(configured.code, 0, configured.stderr);
  assert.equal(JSON.parse(configured.stdout).cmsAuthStatus, 302);
});

test('smoke fails if retired public guestbook or extracted portal route reappears', async (t) => {
  const result = await runSmoke(t, { guestbookStatus: 200 });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /retired route must return 404/);

  const portalLeak = await runSmoke(t, { portalStatus: 200 });
  assert.equal(portalLeak.code, 1);
  assert.match(portalLeak.stderr, /retired route must return 404/);
});

test('smoke fails if Decap config leaks client_secret', async (t) => {
  const result = await runSmoke(t, { cmsConfig: 'client_secret: leaked' });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /must never embed client_secret/);
});

test('smoke fails if /api/contact accepts GET or a JS chunk is missing', async (t) => {
  const badContact = await runSmoke(t, { contactGetStatus: 200 });
  assert.equal(badContact.code, 1);
  assert.match(badContact.stderr, /\/api\/contact must reject GET/);

  const missingJs = await runSmoke(t, { missingChunk: '/assets/chunk.js' });
  assert.equal(missingJs.code, 1);
  assert.match(missingJs.stderr, /chunk\.js/);
});
