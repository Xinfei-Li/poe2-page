import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.ts';

const env = {
  ASSETS: { fetch: async (request) => new Response('asset:' + new URL(request.url).pathname) },
};

test('home application serves its document without owning domain redirects', async () => {
  const response = await worker.fetch(new Request('https://poe2.page/?source=portal'), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('location'), null);
  assert.equal(await response.text(), 'asset:/index.html');
});

test('poe2.page serves the static asset binding', async () => {
  const response = await worker.fetch(new Request('https://poe2.page/poe2_act1_guide.html'), env);
  assert.equal(await response.text(), 'asset:/poe2_act1_guide.html');
});
