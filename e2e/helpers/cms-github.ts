import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sites from '../../src/data/sites.json' with { type: 'json' };

export async function openGithubFixture(page: Page, baseURL: string, catalog: typeof sites) {
  const blob = (text: string) =>
    createHash('sha1')
      .update('blob ' + Buffer.byteLength(text) + '\0' + text)
      .digest('hex');
  const files = await Promise.all(
    ['sites', 'navigation', 'site-config'].map(async (name) => {
      const path = 'src/data/' + name + '.json';
      const text = name === 'sites' ? JSON.stringify(catalog) : await readFile(path, 'utf8');
      return { path, text, sha: blob(text), size: Buffer.byteLength(text), type: 'blob' };
    }),
  );
  let head = 'a'.repeat(40);
  const state = { commits: 0, reject: false, written: undefined as typeof sites | undefined };
  await page.context().route('**/admin/config.yml*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        '  name: github',
        '  name: github\n  api_root: ' + baseURL + '/fixture',
      ),
    });
  });
  await page.context().route('**/api/cms/auth?**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<script>onmessage=()=>opener.postMessage('authorization:github:success:{"token":"local-fixture","provider":"github"}',location.origin);opener.postMessage('authorizing:github',location.origin);</script>`,
    }),
  );
  await page.context().route('**/fixture/api/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/user'))
      return route.fulfill({ json: { id: 123, login: 'local-editor', name: 'Local editor' } });
    if (url.pathname.includes('/git/trees/'))
      return route.fulfill({
        json: { tree: files.map(({ text, ...file }) => file), truncated: false },
      });
    if (url.pathname.endsWith('/poe2-page'))
      return route.fulfill({ json: { permissions: { pull: true, push: true } } });
    expect(url.pathname).toMatch(/graphql$/);
    const { query, variables } = route.request().postDataJSON();
    if (query.trim().startsWith('mutation')) {
      expect(query).toContain('createCommitOnBranch');
      const input = variables.input;
      expect(input.expectedHeadOid).toBe(head);
      expect(input.branch).toEqual({
        repositoryNameWithOwner: 'Xinfei-Li/poe2-page',
        branchName: 'main',
      });
      expect(input.fileChanges.deletions).toEqual([]);
      expect(input.fileChanges.additions).toHaveLength(1);
      expect(input.fileChanges.additions[0].path).toBe('src/data/sites.json');
      if (state.reject)
        return route.fulfill({
          json: { errors: [{ message: 'Fixture rejected write', type: 'FORBIDDEN' }] },
        });
      const text = Buffer.from(input.fileChanges.additions[0].contents, 'base64').toString('utf8');
      state.written = JSON.parse(text);
      state.commits++;
      Object.assign(files[0], { text, size: Buffer.byteLength(text), sha: blob(text) });
      head = 'b'.repeat(40);
      const commit: Record<string, unknown> = { oid: head, committedDate: '2026-12-13T12:00:00Z' };
      for (const [alias] of query.matchAll(/file_\d+(?=:)/g)) commit[alias] = { oid: files[0].sha };
      return route.fulfill({ json: { data: { createCommitOnBranch: { commit } } } });
    }
    const repository: Record<string, unknown> = {
      defaultBranchRef: { name: 'main' },
      ref: {
        refUpdateRule: null,
        target: { oid: head, history: { nodes: [{ oid: head, message: 'Catalog' }] } },
      },
    };
    for (const [, alias, sha] of query.matchAll(/(content_\d+):\s*object\(oid: "([^"]+)"\)/g))
      repository[alias] = { text: files.find((f) => f.sha === sha)!.text, isTruncated: false };
    for (const [alias] of query.matchAll(/commit_\d+(?=:)/g))
      repository[alias] = { target: { history: { nodes: [] } } };
    return route.fulfill({ json: { data: { repository } } });
  });
  await page.goto('/admin/editor.html');
  await page
    .getByRole('button', { name: /GitHub/i })
    .first()
    .click();
  return state;
}
