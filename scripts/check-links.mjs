// Weekly read-only link check for every catalog entry (public and hidden).
// Sends HEAD first and falls back to GET; never writes data or commits.
// Usage: node scripts/check-links.mjs [--sites file] [--report out.md] [--json out.json]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_SITES_FILE = path.join(repoRoot, 'src', 'data', 'sites.json');
export const SITE_ORIGIN = 'https://poe2.page';
export const USER_AGENT =
  'Mozilla/5.0 (compatible; poe2.page-link-checker/1.0; +https://github.com/Xinfei-Li/poe2-page)';
export const REPORT_TITLE = '死链周报';

/** Result kinds. Only `ok` and `uncertain` are not counted as dead links. */
export const linkKinds = {
  ok: '正常',
  redirect: '跳转到其他域名',
  http: 'HTTP 错误',
  network: '超时或无法连接',
  uncertain: '无法自动判断',
};

const CHALLENGE_BODY =
  /just a moment|cf-chl|challenge-platform|attention required|captcha|ddos-guard/i;

function baseHost(hostname) {
  return hostname
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');
}

/** Same site when the hosts match ignoring `www.`, or one is a subdomain of the other. */
export function sameSite(a, b) {
  const x = baseHost(new URL(a).hostname);
  const y = baseHost(new URL(b).hostname);
  return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
}

function looksLikeBotWall(status, headers, body = '') {
  const server = (headers.get('server') ?? '').toLowerCase();
  if (headers.get('cf-mitigated') === 'challenge') return true;
  if ([401, 403, 429, 451].includes(status)) return true;
  if (
    (status === 503 || status === 202) &&
    (server.includes('cloudflare') || CHALLENGE_BODY.test(body))
  )
    return true;
  return status >= 400 && CHALLENGE_BODY.test(body);
}

/**
 * Classify one HTTP response. `body` is a short prefix of a GET body (may be empty for HEAD).
 * Returns `{ kind, reason }`.
 */
export function classifyResponse({ url, finalUrl, status, headers, body = '' }) {
  if (looksLikeBotWall(status, headers, body)) {
    const note =
      headers.get('cf-mitigated') === 'challenge'
        ? 'Cloudflare 挑战页'
        : CHALLENGE_BODY.test(body)
          ? '页面含反爬或验证码脚本'
          : '可能拦截了自动请求';
    return {
      kind: 'uncertain',
      reason: `HTTP ${status}，${note}`,
    };
  }
  if (status >= 400) return { kind: 'http', reason: `HTTP ${status}` };
  if (finalUrl && !sameSite(url, finalUrl)) {
    return { kind: 'redirect', reason: `跳转到 ${new URL(finalUrl).host}（${finalUrl}）` };
  }
  return { kind: 'ok', reason: `HTTP ${status}` };
}

/** Classify a fetch failure (timeout, DNS, refused connection, TLS). */
export function classifyError(error) {
  const code = error?.cause?.code ?? error?.code ?? '';
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || /TIMEOUT/.test(code))
    return { kind: 'network', reason: '请求超时' };
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN')
    return { kind: 'network', reason: `DNS 解析失败（${code}）` };
  if (/CERT|SSL|TLS/i.test(code) || /certificate/i.test(error?.cause?.message ?? ''))
    return { kind: 'network', reason: `TLS 证书错误（${code || 'certificate'}）` };
  if (code) return { kind: 'network', reason: `连接失败（${code}）` };
  return { kind: 'network', reason: `请求失败（${error?.message ?? 'unknown error'}）` };
}

async function readPrefix(response, limit = 32_768) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (size < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, limit));
}

async function request(url, method, timeoutMs, fetchImpl) {
  const response = await fetchImpl(url, {
    method,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'user-agent': USER_AGENT,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
  });
  const body = method === 'GET' ? await readPrefix(response) : '';
  if (method === 'HEAD') await response.body?.cancel().catch(() => {});
  return {
    status: response.status,
    finalUrl: response.url || url,
    headers: response.headers,
    body,
  };
}

/** Check one URL: HEAD, then GET when HEAD fails or returns an error status. */
export async function checkUrl(url, { timeoutMs = 15_000, fetchImpl = fetch } = {}) {
  let head;
  try {
    head = await request(url, 'HEAD', timeoutMs, fetchImpl);
    const verdict = classifyResponse({ url, ...head });
    if (verdict.kind === 'ok' || verdict.kind === 'redirect')
      return { ...verdict, finalUrl: head.finalUrl };
  } catch {
    // Some servers drop HEAD requests; GET below decides.
  }
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const got = await request(url, 'GET', timeoutMs, fetchImpl);
      return { ...classifyResponse({ url, ...got }), finalUrl: got.finalUrl };
    } catch (error) {
      lastError = error;
      const verdict = classifyError(error);
      if (verdict.reason === '请求超时') break; // do not wait twice for a hanging host
    }
  }
  return classifyError(lastError);
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index], index);
      }
    }),
  );
  return results;
}

/** Check all entries, including hidden ones. Relative catalog paths resolve on poe2.page. */
export async function checkSites(
  sites,
  { concurrency = 6, timeoutMs, fetchImpl, origin = SITE_ORIGIN } = {},
) {
  return mapLimit(sites, concurrency, async (site) => {
    const url = new URL(site.url, origin).href;
    const result = await checkUrl(url, { timeoutMs, fetchImpl });
    return { id: site.id, title: site.title, url, hidden: Boolean(site.hidden), ...result };
  });
}

function escapeCell(text) {
  return String(text)
    .replace(/\|/g, '\\|')
    .replace(/[\r\n]+/g, ' ');
}

/** Markdown issue body listing only entries with problems. */
export function renderReport(results, { checkedAt = new Date(), runUrl } = {}) {
  const problems = results.filter((r) => r.kind !== 'ok' && r.kind !== 'uncertain');
  const uncertain = results.filter((r) => r.kind === 'uncertain');
  const row = (r) =>
    `| ${escapeCell(r.title)}${r.hidden ? '（隐藏）' : ''} | \`${escapeCell(r.id)}\` | ${escapeCell(r.url)} | ${linkKinds[r.kind]}：${escapeCell(r.reason)} |`;
  const lines = [
    `> 每周一 08:00（北京时间）自动检查 \`src/data/sites.json\` 的全部 ${results.length} 个条目（含隐藏），只发只读 HEAD/GET 请求，不会修改数据。`,
    `> 最近一次检查：${checkedAt.toISOString().replace('T', ' ').slice(0, 16)} UTC${runUrl ? ` · [运行记录](${runUrl})` : ''}`,
    '',
    `**结果**：正常 ${results.filter((r) => r.kind === 'ok').length} · 有问题 ${problems.length} · 无法自动判断 ${uncertain.length}`,
    '',
  ];
  if (problems.length) {
    lines.push(
      '## 有问题的条目',
      '',
      '| 网站 | ID | 网址 | 原因 |',
      '| --- | --- | --- | --- |',
      ...problems.map(row),
      '',
    );
  } else {
    lines.push('本周没有发现死链。', '');
  }
  if (uncertain.length) {
    lines.push(
      '<details><summary>无法自动判断（站点拦截自动请求或需要人工打开确认，不计为死链）</summary>',
      '',
      '| 网站 | ID | 网址 | 原因 |',
      '| --- | --- | --- | --- |',
      ...uncertain.map(row),
      '',
      '</details>',
      '',
    );
  }
  lines.push(
    '处理方式：在后台核实后修改网址或隐藏条目，并可填写「最后核验日期」。网络抖动可能导致偶发超时，连续两周出现再处理。',
  );
  return lines.join('\n');
}

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index !== -1 ? process.argv[index + 1] : undefined;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const sitesFile = path.resolve(argValue('--sites') ?? DEFAULT_SITES_FILE);
  const sites = JSON.parse(await readFile(sitesFile, 'utf8'));
  const results = await checkSites(sites, {
    concurrency: Number(argValue('--concurrency') ?? 6),
    timeoutMs: Number(argValue('--timeout') ?? 15_000),
  });
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  const runUrl =
    GITHUB_SERVER_URL && GITHUB_REPOSITORY && GITHUB_RUN_ID
      ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
      : undefined;
  const report = renderReport(results, { runUrl });
  const reportFile = argValue('--report');
  const jsonFile = argValue('--json');
  if (reportFile) await writeFile(reportFile, `${report}\n`);
  if (jsonFile) await writeFile(jsonFile, `${JSON.stringify(results, null, 2)}\n`);
  if (!reportFile) console.log(report);
  const counts = Object.fromEntries(
    Object.keys(linkKinds).map((k) => [k, results.filter((r) => r.kind === k).length]),
  );
  console.error(JSON.stringify({ checked: results.length, ...counts }));
}
