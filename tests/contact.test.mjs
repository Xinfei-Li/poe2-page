import test from 'node:test';
import assert from 'node:assert/strict';
import { submitContact, validateContactDraft } from '../src/scripts/contact.ts';

test('validateContactDraft enforces category enum, 10..4000 length, and share-site URL rules', () => {
  assert.equal(
    validateContactDraft({
      category: 'invalid',
      message: '这是一条超过十个字的测试留言',
      turnstileToken: 'tok',
    }).ok,
    false,
  );
  assert.equal(
    validateContactDraft({ category: 'bug', message: '太短了', turnstileToken: 'tok' }).ok,
    false,
  );
  assert.equal(
    validateContactDraft({
      category: 'share-site',
      message: '推荐一个非常好用的流放之路2查询网站，内容很全！',
      websiteName: '',
      websiteUrl: 'https://example.com',
      turnstileToken: 'tok',
    }).ok,
    false,
  );
  assert.equal(
    validateContactDraft({
      category: 'share-site',
      message: '推荐一个非常好用的流放之路2查询网站，内容很全！',
      websiteName: '示例站',
      websiteUrl: 'http://127.0.0.1/bad',
      turnstileToken: 'tok',
    }).ok,
    false,
  );

  const valid = validateContactDraft({
    category: 'share-site',
    message: '推荐一个非常好用的流放之路2查询网站，内容很全！',
    websiteName: '示例工具站',
    websiteUrl: 'https://example.com/poe2',
    replyEmail: 'player@example.com',
    turnstileToken: 'cf-turnstile-token',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.payload.category, 'share-site');
    assert.equal(valid.payload.websiteName, '示例工具站');
    assert.equal(valid.payload.websiteUrl, 'https://example.com/poe2');
    assert.equal(valid.payload.replyEmail, 'player@example.com');
    assert.equal(valid.payload.turnstileToken, 'cf-turnstile-token');
  }
});

test('submitContact handles 200 ok, 429 rate-limit, error JSON, and never fakes success', async () => {
  const payload = {
    category: 'bug',
    message: '手机端筛选按钮偶尔需要点两次才能展开，希望能优化一下。',
    turnstileToken: 'tok',
  };

  const okRes = await submitContact(
    payload,
    async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
  );
  assert.deepEqual(okRes, { ok: true });

  const rateLimited = await submitContact(
    payload,
    async () =>
      new Response(JSON.stringify({ ok: false, code: 'RATE_LIMITED', message: '请求太频繁' }), {
        status: 429,
        headers: { 'Retry-After': '120' },
      }),
  );
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) {
    assert.equal(rateLimited.status, 429);
    assert.equal(rateLimited.retryAfter, 120);
  }

  const fakeOk = await submitContact(
    payload,
    async () =>
      new Response(
        JSON.stringify({ ok: false, code: 'MAIL_UNAVAILABLE', message: '邮件服务不可用' }),
        {
          status: 503,
        },
      ),
  );
  assert.equal(fakeOk.ok, false);

  const netErr = await submitContact(payload, async () => {
    throw new Error('offline');
  });
  assert.equal(netErr.ok, false);
});
