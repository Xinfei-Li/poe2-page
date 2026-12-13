import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sites from '../src/data/sites.json' with { type: 'json' };
import { isBanRiskSite } from '../src/scripts/ban-risk.ts';
import { siteTiers, tierLabels } from '../src/scripts/tiers.ts';

for (const upgrade of [false, true])
  test(
    'GitHub catalog shows each tier after ' +
      (upgrade ? 'a cached client upgrade' : 'a cold start'),
    async ({ page, context, baseURL, isMobile }, info) => {
      test.skip(isMobile, 'The CMS table is a desktop view.');
      test.setTimeout(90000);
      const scriptErrors: string[] = [];
      page.on('pageerror', (error) => {
        scriptErrors.push(error.message);
        console.log('CMS script error:', error.message);
      });
      // Replay a client that used the built-in JSON reader and cached the raw parsed
      // array before the tier column existed. Retain its real IndexedDB on reload.
      let legacy = upgrade;
      if (upgrade) {
        await context.route('**/admin/vendor/sveltia-cms.js*', async (route) =>
          legacy
            ? route.fulfill({
                contentType: 'text/javascript',
                body: await readFile('node_modules/@sveltia/cms/dist/sveltia-cms.js'),
              })
            : route.continue(),
        );
        await context.route(
          /\/admin\/(?:navigation-format|publish-selection|purpose-selection)\.js/,
          (route) =>
            legacy ? route.fulfill({ contentType: 'text/javascript', body: '' }) : route.continue(),
        );
      }
      const files = await Promise.all(
        ['sites', 'navigation', 'site-config'].map(async (name) => {
          const path = 'src/data/' + name + '.json';
          const body = await readFile(path, 'utf8');
          const text =
            name === 'sites' && process.env.CMS_GITHUB_RESPONSE
              ? JSON.parse(await readFile(process.env.CMS_GITHUB_RESPONSE, 'utf8')).data.repository
                  .object.text
              : body;
          const size = Buffer.byteLength(text);
          return {
            path,
            size,
            text,
            type: 'blob',
            sha: createHash('sha1')
              .update('blob ' + size + '\0' + text)
              .digest('hex'),
          };
        }),
      );
      let blobReads = 0;
      await context.route('**/admin/config.yml*', async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          body: (await response.text()).replace(
            '  name: github',
            '  name: github\n  api_root: ' + baseURL + '/fixture',
          ),
        });
      });
      await context.route('**/api/cms/auth?**', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: `<script>
    onmessage=()=>opener.postMessage('authorization:github:success:{"token":"local-fixture","provider":"github"}',location.origin);
    opener.postMessage('authorizing:github',location.origin);</script>`,
        }),
      );
      await context.route('**/fixture/api/**', async (route) => {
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
        const { query } = route.request().postDataJSON();
        expect(query.trim()).toMatch(/^query/);
        const repository: Record<string, unknown> = {
          defaultBranchRef: { name: 'main' },
          ref: {
            refUpdateRule: null,
            target: { history: { nodes: [{ oid: 'a'.repeat(40), message: 'Catalog' }] } },
          },
        };
        for (const [, alias, sha] of query.matchAll(/(content_\d+):\s*object\(oid: "([^"]+)"\)/g)) {
          repository[alias] = { text: files.find((f) => f.sha === sha)!.text, isTruncated: false };
          blobReads++;
        }
        for (const [alias] of query.matchAll(/commit_\d+(?=:)/g))
          repository[alias] = { target: { history: { nodes: [] } } };
        return route.fulfill({ json: { data: { repository } } });
      });
      await page.goto('/admin/editor.html');
      await page
        .getByRole('button', { name: /GitHub/i })
        .first()
        .click();
      const filter = page.getByRole('button', { name: 'Filter', exact: true });
      const toggle = async (name: string) => {
        await filter.click();
        await page.getByRole('menuitemcheckbox', { name }).click();
        await page.keyboard.press('Escape');
      };
      const grid = page.getByRole('grid');
      const rows = grid.getByRole('row').filter({ has: page.getByRole('gridcell') });
      await page.setViewportSize({ width: 1920, height: 6000 });
      const verify = async (entries: typeof sites) => {
        await expect(rows).toHaveCount(entries.length);
        const rendered = await rows.evaluateAll((rs) =>
          rs.map((r) => [
            r.getAttribute('aria-label'),
            (r.querySelector('[data-key="tier"]') as HTMLElement).innerText.trim(),
          ]),
        );
        expect(Object.fromEntries(rendered)).toEqual(
          Object.fromEntries(
            entries.map((s) => [
              s.title,
              isBanRiskSite(s as never) ? '' : tierLabels[s.tier as keyof typeof tierLabels],
            ]),
          ),
        );
        expect(await grid.locator('[data-key="cmsScore"]').count()).toBe(0);
      };
      if (upgrade) {
        await expect(rows).toHaveCount(sites.filter((s) => s.hidden).length);
        const before = blobReads;
        legacy = false;
        await page.reload();
        await verify(sites.filter((s) => s.hidden));
        expect(blobReads).toBe(before);
      } else await verify(sites.filter((s) => s.hidden));
      await toggle('只看隐藏');
      await verify(sites);
      await page.setViewportSize({ width: 1920, height: 960 });
      await page.screenshot({ path: info.outputPath('github-catalog-tiers.png') });
      await page.setViewportSize({ width: 1920, height: 6000 });
      // Wait for the virtualized grid to measure the restored viewport before sorting.
      await verify(sites);
      await expect(grid.getByRole('columnheader', { name: /评分|十分制/ })).toHaveCount(0);
      const column = grid.getByRole('columnheader', { name: /推荐档位/ });
      for (let click = 0; click < 2; click++) {
        await column.click();
        await verify(sites);
        // The cell shows the label; Sveltia sorts a select column by its stored value.
        const values = (await rows.locator('[data-key="tier"]').allInnerTexts()).map(
          (label) => siteTiers.find((tier) => tierLabels[tier] === label.trim())!,
        );
        expect(values.filter((value) => !value)).toHaveLength(
          sites.filter((site) => isBanRiskSite(site as never)).length,
        );
        const ranked = values.filter(Boolean);
        const direction = (await column.getAttribute('aria-sort')) === 'ascending' ? 1 : -1;
        expect(ranked).toEqual([...ranked].sort((a, b) => direction * a.localeCompare(b)));
      }
      await toggle('只看公开');
      await verify(sites.filter((s) => !s.hidden));
      await toggle('只看公开');
      await verify(sites);
      expect(blobReads).toBeGreaterThan(0);
      const before = blobReads;
      await page.reload();
      await verify(sites);
      expect(blobReads).toBe(before);
      expect(scriptErrors).toEqual([]);
    },
  );
