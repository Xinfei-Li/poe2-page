import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InMemoryRateLimiter,
  buildContactMimeMessage,
  contactCategories,
  handleContactPost,
  validateContactPayload,
} from '../src/server/contact-api.ts';
import * as contactRoute from '../src/pages/api/contact.ts';

const configuredEnv = {
  CONTACT_ALLOWED_ORIGIN: 'https://poe2.page',
  CONTACT_TO_EMAIL: 'owner@example.com',
  CONTACT_FROM_EMAIL: 'noreply@poe2.page',
  TURNSTILE_SECRET_KEY: 'turnstile-secret-test',
};

function makeRequest(body, extraHeaders = {}, method = 'POST') {
  return new Request('https://poe2.page/api/contact', {
    method,
    headers: {
      Origin: 'https://poe2.page',
      'Sec-Fetch-Site': 'same-origin',
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
      ...extraHeaders,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function mockTurnstileFetch(result = { success: true, hostname: 'poe2.page' }, status = 200) {
  return async (url) => {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    return new Response(JSON.stringify(result), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

test('contact route disables prerendering and rejects non-POST methods', async () => {
  assert.equal(contactRoute.prerender, false);
  const res = await contactRoute.ALL();
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.code, 'METHOD_NOT_ALLOWED');
});

test('validates all five categories, message length 10..4000, share-site fields, and optional replyEmail', () => {
  for (const category of contactCategories) {
    const payload = {
      category,
      message: '这是一条足够长度的私密反馈消息，用于验证表单提交。',
      turnstileToken: 'tok-valid-123',
      ...(category === 'share-site'
        ? { websiteName: 'PoE2DB', websiteUrl: 'https://poe2db.tw/cn/' }
        : {}),
    };
    const result = validateContactPayload(payload);
    assert.equal(result.ok, true, category);
  }

  // Invalid category
  assert.equal(
    validateContactPayload({
      category: 'guestbook',
      message: '这是一条足够长度的私密反馈消息。',
      turnstileToken: 'tok',
    }).ok,
    false,
  );

  // Message length bounds: 9 rejected, 10 accepted, 4000 accepted, 4001 rejected
  assert.equal(
    validateContactPayload({
      category: 'bug',
      message: '九个字不够长啊哦吗',
      turnstileToken: 'tok',
    }).ok,
    false,
  );
  assert.equal(
    validateContactPayload({
      category: 'bug',
      message: '十个字刚好满足最小长',
      turnstileToken: 'tok',
    }).ok,
    true,
  );
  assert.equal(
    validateContactPayload({ category: 'bug', message: 'a'.repeat(4000), turnstileToken: 'tok' })
      .ok,
    true,
  );
  assert.equal(
    validateContactPayload({ category: 'bug', message: 'a'.repeat(4001), turnstileToken: 'tok' })
      .ok,
    false,
  );

  // share-site requires websiteName + public http(s) websiteUrl
  assert.equal(
    validateContactPayload({
      category: 'share-site',
      message: '推荐一个很实用的流放之路2资料站给大家。',
      websiteName: '示例站',
      turnstileToken: 'tok',
    }).ok,
    false,
  );
  assert.equal(
    validateContactPayload({
      category: 'share-site',
      message: '推荐一个很实用的流放之路2资料站给大家。',
      websiteName: '内网地址',
      websiteUrl: 'http://127.0.0.1/admin',
      turnstileToken: 'tok',
    }).ok,
    false,
  );
  assert.equal(
    validateContactPayload({
      category: 'share-site',
      message: '推荐一个很实用的流放之路2资料站给大家。',
      websiteName: '恶意协议',
      websiteUrl: 'javascript:alert(1)',
      turnstileToken: 'tok',
    }).ok,
    false,
  );

  // Email header injection attempts strictly rejected
  for (const maliciousEmail of [
    'user@example.com\r\nBcc: victim@example.com',
    'user@example.com\nTo: victim@example.com',
    'a@example.com, b@example.com',
    'Name <user@example.com>',
  ]) {
    const check = validateContactPayload({
      category: 'other',
      message: '测试邮件头注入防护机制是否生效。',
      replyEmail: maliciousEmail,
      turnstileToken: 'tok',
    });
    assert.equal(check.ok, false, maliciousEmail);
  }
});

test('rejects cross-origin, wrong media type, oversized payload, and honeypot without sending mail', async () => {
  let mailSent = false;
  const opts = {
    fetchImpl: mockTurnstileFetch(),
    sendEmailImpl: async () => {
      mailSent = true;
    },
    fallbackLimiter: new InMemoryRateLimiter(20, 60_000),
  };

  assert.equal(
    (
      await handleContactPost(
        makeRequest(
          { category: 'bug', message: '这是一条长度足够的反馈信息。', turnstileToken: 'tok' },
          { Origin: 'https://evil.example' },
        ),
        configuredEnv,
        opts,
      )
    ).status,
    403,
  );

  assert.equal(
    (
      await handleContactPost(
        makeRequest(
          { category: 'bug', message: '这是一条长度足够的反馈信息。', turnstileToken: 'tok' },
          { 'Content-Type': 'text/plain' },
        ),
        configuredEnv,
        opts,
      )
    ).status,
    415,
  );

  assert.equal(
    (
      await handleContactPost(
        makeRequest(JSON.stringify({ category: 'bug', message: 'x'.repeat(20_000) })),
        configuredEnv,
        opts,
      )
    ).status,
    413,
  );

  const hpRes = await handleContactPost(
    makeRequest({
      category: 'bug',
      message: '这是一条长度足够的机器人垃圾反馈。',
      turnstileToken: 'tok',
      honeypot: 'http://spam.example',
    }),
    configuredEnv,
    opts,
  );
  assert.equal(hpRes.status, 400);
  assert.equal((await hpRes.json()).ok, false);
  assert.equal(mailSent, false);
});

test('enforces 429 rate limiting via Cloudflare binding and fallback limiter', async () => {
  const limitedEnv = {
    ...configuredEnv,
    CONTACT_RATE_LIMITER: {
      limit: async () => ({ success: false }),
    },
  };
  const res = await handleContactPost(
    makeRequest({
      category: 'bug',
      message: '这是一条长度足够的反馈信息用于限流测试。',
      turnstileToken: 'tok',
    }),
    limitedEnv,
    { fetchImpl: mockTurnstileFetch(), sendEmailImpl: async () => {} },
  );
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '60');
  assert.deepEqual(await res.json(), {
    ok: false,
    code: 'RATE_LIMITED',
    message: '提交过于频繁，请 1 分钟后再试。',
  });

  // Fallback limiter allows 2 then blocks 3rd
  const fallbackLimiter = new InMemoryRateLimiter(2, 60_000);
  const opts = {
    fetchImpl: mockTurnstileFetch(),
    sendEmailImpl: async () => {},
    fallbackLimiter,
    now: () => 1_700_000_000_000,
  };
  const payload = {
    category: 'suggestion',
    message: '建议增加更多快捷筛选与说明文档。',
    turnstileToken: 'tok',
  };
  assert.equal((await handleContactPost(makeRequest(payload), configuredEnv, opts)).status, 200);
  assert.equal((await handleContactPost(makeRequest(payload), configuredEnv, opts)).status, 200);
  assert.equal((await handleContactPost(makeRequest(payload), configuredEnv, opts)).status, 429);
});

test('fails closed with 503 when Turnstile or email config is missing and never fakes success', async () => {
  const res = await handleContactPost(
    makeRequest({
      category: 'other',
      message: '测试缺少服务端配置时的明确阻塞返回。',
      turnstileToken: 'tok',
    }),
    { CONTACT_ALLOWED_ORIGIN: 'https://poe2.page' },
    { fallbackLimiter: new InMemoryRateLimiter(10, 60_000) },
  );
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.code, 'CONTACT_NOT_CONFIGURED');
  assert.deepEqual(body.missing, [
    'TURNSTILE_SECRET_KEY',
    'CONTACT_TO_EMAIL',
    'CONTACT_FROM_EMAIL',
    'CONTACT_EMAIL',
  ]);
});

test('verifies Turnstile server-side, sends only to fixed recipient, and returns 200 only after delivery succeeds', async () => {
  // Turnstile rejection
  const failedTurnstile = await handleContactPost(
    makeRequest({
      category: 'broken-link',
      message: '某个链接似乎打不开了，请站长检查一下。',
      websiteUrl: 'https://example.com/broken',
      turnstileToken: 'bad-tok',
    }),
    configuredEnv,
    {
      fetchImpl: mockTurnstileFetch({ success: false }),
      sendEmailImpl: async () => {
        throw new Error('must not send mail');
      },
      fallbackLimiter: new InMemoryRateLimiter(10, 60_000),
    },
  );
  assert.equal(failedTurnstile.status, 403);
  assert.equal((await failedTurnstile.json()).code, 'TURNSTILE_FAILED');

  // Mail delivery failure must NOT return 200
  const failedDelivery = await handleContactPost(
    makeRequest({
      category: 'bug',
      message: '模拟发送邮件接口失败，必须返回失败响应。',
      turnstileToken: 'good-tok',
    }),
    configuredEnv,
    {
      fetchImpl: mockTurnstileFetch(),
      sendEmailImpl: async () => {
        throw new Error('SMTP rejected');
      },
      fallbackLimiter: new InMemoryRateLimiter(10, 60_000),
    },
  );
  assert.equal(failedDelivery.status, 502);
  assert.equal((await failedDelivery.json()).ok, false);

  // Successful delivery via mock transport
  const sentEmails = [];
  const okRes = await handleContactPost(
    makeRequest({
      category: 'share-site',
      websiteName: '流放资料库',
      websiteUrl: 'https://poe2db.tw/cn/',
      replyEmail: 'visitor@example.net',
      message: '这个站点的词缀与技能查询非常全面，推荐收录到首页。',
      turnstileToken: 'good-tok',
    }),
    configuredEnv,
    {
      fetchImpl: mockTurnstileFetch(),
      sendEmailImpl: async (email) => {
        sentEmails.push(email);
      },
      fallbackLimiter: new InMemoryRateLimiter(10, 60_000),
      now: () => 1_700_000_000_000,
    },
  );
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), { ok: true });
  assert.equal(sentEmails.length, 1);
  // Fixed recipient strictly enforced (never relays to visitor@example.net)
  assert.equal(sentEmails[0].to, 'owner@example.com');
  assert.equal(sentEmails[0].from, 'noreply@poe2.page');
  assert.match(sentEmails[0].raw, /^From: PoE2\.page <noreply@poe2\.page>\r\n/);
  assert.match(sentEmails[0].raw, /\r\nTo: <owner@example\.com>\r\n/);
  assert.match(sentEmails[0].raw, /\r\nReply-To: <visitor@example\.net>\r\n/);
  assert.match(sentEmails[0].raw, /\r\nX-Contact-Category: share-site\r\n/);
  assert.match(sentEmails[0].raw, /\r\nContent-Transfer-Encoding: base64\r\n/);
});

test('MIME builder decodes cleanly to full structured UTF-8 text', () => {
  const mime = buildContactMimeMessage(
    {
      category: 'suggestion',
      message: '希望增加离线查价工具说明。',
      turnstileToken: 'tok',
    },
    'noreply@poe2.page',
    'owner@example.com',
    1_700_000_000_000,
  );
  const [, rawBody] = mime.raw.split('\r\n\r\n');
  const decoded = Buffer.from(rawBody.replaceAll('\r\n', ''), 'base64').toString('utf8');
  assert.match(decoded, /分类：功能建议 \(suggestion\)/);
  assert.match(decoded, /希望增加离线查价工具说明。/);
});
