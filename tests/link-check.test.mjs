import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import {
  USER_AGENT,
  checkSites,
  checkUrl,
  classifyError,
  classifyResponse,
  renderReport,
  sameSite,
} from '../scripts/check-links.mjs';

// Local fake servers only: 127.0.0.1 and localhost count as two different domains.
function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const seen = [];
let other;
let main;
let closedPort;

test.before(async () => {
  other = await listen((req, res) => res.end('elsewhere'));
  main = await listen((req, res) => {
    seen.push({ method: req.method, url: req.url, ua: req.headers['user-agent'] });
    const route = req.url;
    if (route === '/ok') return res.end('fine');
    if (route === '/no-head') {
      res.statusCode = req.method === 'HEAD' ? 405 : 200;
      return res.end('fine');
    }
    if (route === '/gone') {
      res.statusCode = 404;
      return res.end('missing');
    }
    if (route === '/broken') {
      res.statusCode = 500;
      return res.end('oops');
    }
    if (route === '/same-site-redirect') {
      res.writeHead(301, { location: '/ok' });
      return res.end();
    }
    if (route === '/moved') {
      res.writeHead(302, { location: `http://localhost:${other.address().port}/parked` });
      return res.end();
    }
    if (route === '/challenge') {
      res.writeHead(403, { server: 'cloudflare', 'cf-mitigated': 'challenge' });
      return res.end('<title>Just a moment...</title>');
    }
    if (route === '/cf-503') {
      res.writeHead(503, { server: 'cloudflare' });
      return res.end('<html>cf-chl</html>');
    }
    if (route === '/forbidden') {
      res.statusCode = 403;
      return res.end('no bots');
    }
    if (route === '/hang') return; // never answers
    res.statusCode = 404;
    res.end();
  });
  const temp = await listen(() => {});
  closedPort = temp.address().port;
  await new Promise((resolve) => temp.close(resolve));
});

test.after(() => {
  main.closeAllConnections();
  main.close();
  other.close();
});

const at = (route) => `http://127.0.0.1:${main.address().port}${route}`;

test('healthy links and same-site redirects are ok', async () => {
  assert.equal((await checkUrl(at('/ok'))).kind, 'ok');
  assert.equal((await checkUrl(at('/same-site-redirect'))).kind, 'ok');
});

test('HEAD rejected with 405 falls back to GET', async () => {
  seen.length = 0;
  const result = await checkUrl(at('/no-head'));
  assert.equal(result.kind, 'ok');
  assert.deepEqual(
    seen.map((r) => r.method),
    ['HEAD', 'GET'],
  );
  assert.ok(seen.every((r) => r.ua === USER_AGENT));
});

test('4xx and 5xx are http problems', async () => {
  assert.deepEqual(await checkUrl(at('/gone')), {
    kind: 'http',
    reason: 'HTTP 404',
    finalUrl: at('/gone'),
  });
  assert.equal((await checkUrl(at('/broken'))).kind, 'http');
});

test('redirects to another domain are reported', async () => {
  const result = await checkUrl(at('/moved'));
  assert.equal(result.kind, 'redirect');
  assert.match(result.reason, /localhost/);
});

test('Cloudflare challenges and 403 bot walls are uncertain, not dead', async () => {
  for (const route of ['/challenge', '/cf-503', '/forbidden']) {
    assert.equal((await checkUrl(at(route))).kind, 'uncertain', route);
  }
});

test('timeouts and refused connections are network problems', async () => {
  const slow = await checkUrl(at('/hang'), { timeoutMs: 300 });
  assert.deepEqual(slow, { kind: 'network', reason: '请求超时' });
  const refused = await checkUrl(`http://127.0.0.1:${closedPort}/`, { timeoutMs: 2000 });
  assert.equal(refused.kind, 'network');
  assert.match(refused.reason, /ECONNREFUSED/);
});

test('DNS and TLS errors are classified', () => {
  const dns = new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
  assert.match(classifyError(dns).reason, /DNS/);
  const tls = new TypeError('fetch failed', { cause: { code: 'CERT_HAS_EXPIRED' } });
  assert.match(classifyError(tls).reason, /证书/);
});

test('classification helpers', () => {
  assert.ok(sameSite('https://poe2db.tw/cn/', 'https://www.poe2db.tw/cn/x'));
  assert.ok(sameSite('https://example.com/', 'https://docs.example.com/'));
  assert.ok(!sameSite('https://example.com/', 'https://parking.example.net/'));
  const headers = new Headers();
  assert.equal(classifyResponse({ url: 'https://a.com/', status: 429, headers }).kind, 'uncertain');
  assert.equal(classifyResponse({ url: 'https://a.com/', status: 410, headers }).kind, 'http');
  assert.equal(classifyResponse({ url: 'https://a.com/', status: 503, headers }).kind, 'http');
});

test('checkSites covers hidden entries and the report lists only problems', async () => {
  const sites = [
    { id: 'good', title: 'Good', url: at('/ok') },
    { id: 'dead', title: 'Dead', url: at('/gone'), hidden: true },
    { id: 'walled', title: 'Walled', url: at('/challenge') },
  ];
  const results = await checkSites(sites, { concurrency: 2 });
  assert.deepEqual(
    results.map((r) => [r.id, r.kind, r.hidden]),
    [
      ['good', 'ok', false],
      ['dead', 'http', true],
      ['walled', 'uncertain', false],
    ],
  );
  const report = renderReport(results, { checkedAt: new Date('2026-12-14T00:00:00Z') });
  assert.match(report, /正常 1 · 有问题 1 · 无法自动判断 1/);
  assert.match(report, /\| Dead（隐藏） \| `dead` \|.*HTTP 错误：HTTP 404/);
  assert.match(report, /<details>[\s\S]*`walled`/);
  assert.doesNotMatch(report, /`good`/);
  assert.match(renderReport([results[0]]), /本周没有发现死链/);
});

test('link checker identifies itself without personal details', () => {
  assert.doesNotMatch(USER_AGENT, /@|mok3|outlook/i);
  const workflow = readFileSync(
    new URL('../.github/workflows/link-check.yml', import.meta.url),
    'utf8',
  );
  assert.match(workflow, /cron: '0 0 \* \* 1'/);
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /continue-on-error: true/);
  assert.doesNotMatch(workflow, /contents: write|git push|git commit/);
});
