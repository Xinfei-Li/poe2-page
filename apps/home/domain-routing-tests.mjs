import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.ts';

const env = {
  ASSETS: { fetch: async (request) => new Response('asset:' + new URL(request.url).pathname) },
};

test('xinfei.li redirects permanently to poe2.page with path and query intact', async () => {
  const response = await worker.fetch(
    new Request('https://xinfei.li/atlas/editor/?scope=public&id=a%20b'),
    env,
  );
  assert.equal(response.status, 301);
  assert.equal(
    response.headers.get('location'),
    'https://poe2.page/atlas/editor/?scope=public&id=a%20b',
  );
});

test('poe2.page serves the static asset binding', async () => {
  const response = await worker.fetch(new Request('https://poe2.page/poe2_act1_guide.html'), env);
  assert.equal(await response.text(), 'asset:/poe2_act1_guide.html');
});
