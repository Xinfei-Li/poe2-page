import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../apps/home/worker.ts';
import { guestbookApi } from '../apps/home/server/guestbook-api.ts';
import {
  guestbookInput,
  guestbookMessage,
  guestbookUpdate,
} from '../apps/home/shared/guestbook.ts';
import { hash } from '../apps/home/server/auth.ts';

const origin = 'https://poe2.page';
const publicPath = '/api/guestbook';
const adminPath = publicPath + '/admin';
function setup(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../apps/home/server/schema.sql', import.meta.url), 'utf8'));
  t.after(() => db.close());
  const env = {
    ADMIN_PASSWORD: 'guestbook-test-secret',
    ASSETS: { fetch: async () => new Response('asset') },
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql);
        return {
          values: [],
          bind(...values) {
            this.values = values;
            return this;
          },
          async first() {
            return statement.get(...this.values) ?? null;
          },
          async all() {
            return { results: statement.all(...this.values) };
          },
          async run() {
            return { meta: { changes: statement.run(...this.values).changes } };
          },
        };
      },
    },
  };
  const request = (path = publicPath, method = 'GET', body, options = {}) => {
    const headers = new Headers({
      origin,
      'content-type': 'application/json',
      'cf-connecting-ip': '203.0.113.30',
      ...options.headers,
    });
    if (options.withoutOrigin) headers.delete('origin');
    const req = new Request(origin + path, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return options.direct ? guestbookApi(req, env) : worker.fetch(req, env);
  };
  const login = async () => {
    const token = 'a'.repeat(64);
    db.prepare('INSERT OR REPLACE INTO sessions(token,expires) VALUES(?,?)').run(
      await hash(token),
      Date.now() + 60_000,
    );
    return (path = adminPath, method = 'GET', body, options = {}) =>
      request(path, method, body, {
        ...options,
        headers: { cookie: `poe2_admin_session=${token}`, ...options.headers },
      });
  };
  return { db, env, request, login };
}

test('anonymous messages remain private until explicit approval and public payloads exclude abuse keys', async (t) => {
  const { request, login, db } = setup(t);
  const response = await request(publicPath, 'POST', {
    content: '  攻略能增加搜索吗？\r\n谢谢！  ',
  });
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { accepted: true });
  assert.deepEqual(await (await request()).json(), { messages: [], hasMore: false });
  const admin = await login();
  const {
    messages: [message],
  } = await (await admin()).json();
  assert.ok(guestbookMessage(message));
  assert.equal(message.name, '访客');
  assert.equal(message.content, '攻略能增加搜索吗？\n谢谢！');
  assert.equal(message.status, 'pending');
  assert.equal(message.reply, '');
  assert.equal(message.repliedAt, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 0);
  const published = await admin(`${adminPath}/${message.id}`, 'PATCH', {
    status: 'published',
    reply: '已安排。',
  });
  assert.equal(published.status, 200);
  const record = (await published.json()).message;
  assert.ok(guestbookMessage(record));
  assert.equal(record.reply, '已安排。');
  assert.equal(typeof record.repliedAt, 'number');
  const visible = await request();
  assert.equal(visible.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await visible.json()).messages, [record]);
  assert.deepEqual(
    Object.keys(record).sort(),
    ['id', 'name', 'content', 'reply', 'status', 'createdAt', 'updatedAt', 'repliedAt'].sort(),
  );
});

test('every management method rejects anonymous, forged and expired sessions', async (t) => {
  const { request, db } = setup(t);
  const token = 'b'.repeat(64);
  db.prepare('INSERT INTO sessions(token,expires) VALUES(?,?)').run(
    await hash(token),
    Date.now() - 1,
  );
  const id = crypto.randomUUID();
  for (const cookie of [
    '',
    `poe2_admin_session=${token}`,
    `poe2_admin_session=${'c'.repeat(64)}`,
  ]) {
    for (const [path, method, body] of [
      [adminPath, 'GET'],
      [adminPath + '/' + id, 'PATCH', { status: 'published' }],
      [adminPath + '/' + id, 'DELETE'],
    ]) {
      const response = await request(path, method, body, { headers: { cookie } });
      assert.equal(response.status, 403);
      assert.deepEqual(Object.keys(await response.json()), ['error']);
    }
  }
});

test('writes check exact Origin at the worker and direct API boundaries', async (t) => {
  const { request, login } = setup(t);
  const admin = await login();
  const id = crypto.randomUUID();
  for (const direct of [false, true]) {
    for (const headers of [
      { origin: 'https://evil.example' },
      { origin: 'null' },
      { origin: origin + '.evil.example' },
    ]) {
      assert.equal(
        (await request(publicPath, 'POST', { content: '留言' }, { direct, headers })).status,
        403,
      );
      assert.equal(
        (await admin(adminPath + '/' + id, 'PATCH', { reply: '回复' }, { direct, headers })).status,
        403,
      );
      assert.equal(
        (await admin(adminPath + '/' + id, 'DELETE', undefined, { direct, headers })).status,
        403,
      );
    }
    assert.equal(
      (await request(publicPath, 'POST', { content: '留言' }, { direct, withoutOrigin: true }))
        .status,
      403,
    );
  }
});

test('exact fields, text limits, media type and streamed size are enforced before writes', async (t) => {
  const { request, db } = setup(t);
  for (const body of [
    null,
    [],
    {},
    '{broken',
    { content: '' },
    { content: '  ' },
    { content: 'x'.repeat(1001) },
    { content: 'hello\u0000' },
    { content: '留言', name: 'n'.repeat(31) },
    { content: '留言', name: 'a\nb' },
    { content: '留言', status: 'published' },
    { content: '留言', userId: 'private' },
    { content: '留言', html: '<p>unsafe</p>' },
  ])
    assert.equal((await request(publicPath, 'POST', body)).status, 400);
  assert.equal(
    (
      await request(
        publicPath,
        'POST',
        { content: '留言' },
        { headers: { 'content-type': 'text/plain' } },
      )
    ).status,
    415,
  );
  assert.equal(
    (await request(publicPath, 'POST', '字'.repeat(3000), { headers: { 'content-length': '2' } }))
      .status,
    413,
  );
  assert.equal(
    (await request(publicPath, 'POST', '{}', { headers: { 'content-length': '9000' } })).status,
    413,
  );
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_messages').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_limits').get().n, 0);
  assert.equal(
    (await request(publicPath, 'POST', { content: '字'.repeat(1000), name: 'n'.repeat(30) }))
      .status,
    202,
  );
});

test('concurrent identical submissions deduplicate privately without overwriting another message', async (t) => {
  const { request, db } = setup(t);
  const body = { name: '玩家', content: '请增加工具分类' };
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => request(publicPath, 'POST', body)),
  );
  for (const response of responses) {
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { accepted: true });
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_messages').get().n, 1);
  const duplicate = await request(publicPath, 'POST', body, {
    headers: { 'cf-connecting-ip': '203.0.113.31' },
  });
  assert.deepEqual(await duplicate.json(), { accepted: true });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_messages').get().n, 1);
  db.prepare('UPDATE guestbook_messages SET created_at=?').run(Date.now() - 3_600_001);
  assert.equal((await request(publicPath, 'POST', body)).status, 202);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_messages').get().n, 2);
});

test('ten hourly attempts are limited atomically, hashes rotate and expired limits are removed', async (t) => {
  const { request, db } = setup(t);
  let now = Math.floor(Date.now() / 3_600_000) * 3_600_000 + 1000;
  t.mock.method(Date, 'now', () => now);
  const responses = await Promise.all(
    Array.from({ length: 13 }, (_, index) =>
      request(publicPath, 'POST', { content: `留言${index}` }),
    ),
  );
  assert.equal(responses.filter((response) => response.status === 202).length, 10);
  assert.equal(responses.filter((response) => response.status === 429).length, 3);
  assert.equal(
    responses.find((response) => response.status === 429).headers.get('retry-after'),
    '3599',
  );
  const first = db.prepare('SELECT * FROM guestbook_limits').get();
  assert.deepEqual(Object.keys(first).sort(), ['count', 'ip_hash', 'reset']);
  assert.match(first.ip_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.ip_hash, await hash('203.0.113.30'));
  assert.ok(!JSON.stringify(first).includes('203.0.113.30'));
  now += 3_600_000;
  assert.equal((await request(publicPath, 'POST', { content: '下一小时' })).status, 202);
  const limits = db.prepare('SELECT * FROM guestbook_limits').all();
  assert.equal(limits.length, 1);
  assert.equal(limits[0].count, 1);
  assert.notEqual(limits[0].ip_hash, first.ip_hash);
});

test('moderation can reply, publish, hide, clear a reply and delete without altering original text', async (t) => {
  const { request, login, db } = setup(t);
  const text = "<img src=x onerror=alert(1)> '); DROP TABLE archives; --";
  await request(publicPath, 'POST', { name: '<b>玩家</b>', content: text });
  const admin = await login();
  const {
    messages: [message],
  } = await (await admin()).json();
  const path = adminPath + '/' + message.id;
  assert.equal((await admin(path, 'PATCH', { reply: '<script>plain text</script>' })).status, 200);
  assert.equal((await (await request()).json()).messages.length, 0);
  await Promise.all([
    admin(path, 'PATCH', { status: 'published' }),
    admin(path, 'PATCH', { reply: '第二次回复' }),
  ]);
  let visible = (await (await request()).json()).messages[0];
  assert.equal(visible.reply, '第二次回复');
  assert.equal(visible.content, text);
  assert.equal(visible.name, '<b>玩家</b>');
  assert.equal(visible.status, 'published');
  await admin(path, 'PATCH', { status: 'hidden' });
  assert.equal((await (await request()).json()).messages.length, 0);
  assert.equal(
    (await (await admin(adminPath + '?status=hidden')).json()).messages[0].id,
    message.id,
  );
  await admin(path, 'PATCH', { status: 'published', reply: '' });
  visible = (await (await request()).json()).messages[0];
  assert.equal(visible.reply, '');
  assert.equal(visible.repliedAt, null);
  assert.equal((await admin(path, 'DELETE')).status, 200);
  assert.equal((await admin(path, 'DELETE')).status, 404);
  assert.equal((await admin(path, 'PATCH', { reply: 'missing' })).status, 404);
  assert.equal((await (await request()).json()).messages.length, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM navigation_submissions').get().n, 0);
});

test('pagination, filters and malformed management changes stay bounded', async (t) => {
  const { request, login } = setup(t);
  for (let index = 0; index < 4; index++)
    await request(publicPath, 'POST', { content: `留言${index}` });
  const admin = await login();
  const first = await (await admin(adminPath + '?limit=2')).json();
  const last = await (await admin(adminPath + '?limit=2&offset=2')).json();
  assert.equal(first.hasMore, true);
  assert.equal(last.hasMore, false);
  assert.equal(new Set([...first.messages, ...last.messages].map((row) => row.id)).size, 4);
  const records = [...first.messages, ...last.messages];
  for (const message of records.slice(0, 3))
    await admin(`${adminPath}/${message.id}`, 'PATCH', { status: 'published' });
  const publicFirst = await (await request(publicPath + '?limit=2')).json();
  const publicLast = await (await request(publicPath + '?limit=2&offset=2')).json();
  assert.equal(publicFirst.hasMore, true);
  assert.equal(publicLast.hasMore, false);
  assert.deepEqual(
    [...publicFirst.messages, ...publicLast.messages].map((message) => message.id),
    records.slice(0, 3).map((message) => message.id),
  );
  assert.ok(
    [...publicFirst.messages, ...publicLast.messages].every(
      (message) => message.status === 'published',
    ),
  );
  for (const query of [
    '?limit=0',
    '?limit=51',
    '?limit=1&limit=2',
    '?offset=-1',
    '?offset=10001',
    '?offset=9007199254740992',
    '?status=bogus',
    '?extra=value',
  ])
    assert.equal((await admin(adminPath + query)).status, 400);
  assert.equal((await request(publicPath + '?status=pending')).status, 400);
  const path = adminPath + '/' + first.messages[0].id;
  for (const body of [
    {},
    [],
    { status: 'bad' },
    { reply: 'x'.repeat(1001) },
    { reply: 'x\u0000' },
    { content: 'overwrite' },
    { name: 'overwrite' },
  ])
    assert.equal((await admin(path, 'PATCH', body)).status, 400);
  assert.equal((await admin(path, 'PATCH', 'x'.repeat(8193))).status, 413);
  assert.equal((await admin(adminPath + '/invalid', 'DELETE')).status, 400);
  assert.equal((await admin(adminPath, 'POST', {})).status, 405);
  assert.equal((await request(publicPath, 'DELETE')).status, 405);
});

test('unconfigured submissions fail closed and shared parsers reject invalid records', async (t) => {
  const { request, env, db } = setup(t);
  delete env.ADMIN_PASSWORD;
  assert.equal((await request(publicPath, 'POST', { content: '留言' })).status, 503);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_limits').get().n, 0);
  assert.deepEqual(guestbookInput({ name: ' ', content: ' 留言 ' }), {
    name: '访客',
    content: '留言',
  });
  assert.equal(guestbookUpdate({ reply: null }), null);
  assert.equal(guestbookMessage({}), null);
  assert.equal(await guestbookApi(new Request(origin + '/other'), env), null);
});

test('guestbook migration is additive and idempotent without modifying saved archives', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(
      "CREATE TABLE archives(id TEXT PRIMARY KEY,data TEXT); INSERT INTO archives VALUES('old','saved')",
    );
    const migration = readFileSync(
      new URL('../migrations/0004-guestbook.sql', import.meta.url),
      'utf8',
    );
    db.exec(migration);
    db.exec(migration);
    assert.equal(db.prepare('SELECT data FROM archives').get().data, 'saved');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM guestbook_messages').get().n, 0);
  } finally {
    db.close();
  }
});
