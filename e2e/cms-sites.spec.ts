import { expect, test } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { siteTiers, tierLabels } from '../src/scripts/tiers.ts';

import { localData, openLocalEditor } from './helpers/cms';
test('publishes a sorted selection in one local file write', async ({
  page,
  isMobile,
}, testInfo) => {
  test.setTimeout(75000);
  test.skip(isMobile, 'Native selection toolbar is desktop-only.');
  await openLocalEditor(page);
  const hidden = sites.filter((s) => s.hidden);
  await page.setViewportSize({ width: 1800, height: (hidden.length + 5) * 70 });
  const grid = page.getByRole('grid');
  const rows = grid.getByRole('row').filter({ has: page.getByRole('gridcell') });
  await expect(rows).toHaveCount(hidden.length);
  for (const [column, values] of [
    ['网站网址', hidden.map((s) => s.url)],
    ['推荐档位', hidden.map((s) => s.tier)],
  ] as const) {
    const header = grid.getByRole('columnheader', { name: new RegExp(column) });
    for (let direction = 0; direction < 2; direction++) {
      let ascending;
      if (column === '网站网址') {
        await page.getByRole('button', { name: 'Sort', exact: true }).click();
        await page
          .getByRole('menuitemradio', {
            name: new RegExp(`网站网址.*${direction === 0 ? 'A to Z' : 'Z to A'}`),
          })
          .click();
        await page.keyboard.press('Escape');
        ascending = direction === 0;
      } else {
        await header.click();
        ascending = (await header.getAttribute('aria-sort')) === 'ascending';
      }
      const actual = await rows.evaluateAll((rs) => rs.map((r) => r.getAttribute('aria-label')));
      const sorted = actual
        .map((title) => values[hidden.findIndex((s) => s.title === title)])
        .filter((v) => v != null);
      expect(sorted).toEqual(
        [...sorted].sort(
          (a, b) =>
            (ascending ? 1 : -1) *
            (typeof a === 'number' ? a - Number(b) : a.localeCompare(String(b))),
        ),
      );
    }
  }
  const original = await localData(page, 'sites.json');
  expect(JSON.parse(original)).toEqual(sites);
  const selected = [hidden[0], hidden[2]];
  await expect(
    grid.getByRole('row', { name: selected[0].title, exact: true }).locator('[data-key="tier"]'),
  ).toHaveText(tierLabels[selected[0].tier as keyof typeof tierLabels]);
  await expect(grid.getByRole('columnheader', { name: /评分|十分制/ })).toHaveCount(0);
  for (const site of selected)
    await grid.getByRole('row', { name: site.title, exact: true }).getByRole('checkbox').click();
  const publish = page.getByRole('button', { name: '公开所选（2）' });
  await expect(publish).toBeVisible();
  await page.setViewportSize({ width: 1800, height: 900 });
  await page.screenshot({ path: testInfo.outputPath('publish-selection.png') });
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await filter.click();
  await page.getByRole('menuitemcheckbox', { name: '只看隐藏' }).click();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1800, height: (sites.length + 6) * 70 });
  await expect(rows).toHaveCount(sites.length);
  for (const site of [...selected, sites.find((s) => !s.hidden)!]) {
    const box = grid.getByRole('row', { name: site.title, exact: true }).getByRole('checkbox');
    if (!(await box.isChecked())) await box.click();
  }
  await expect(publish).toBeVisible();
  const external = await page.context().newPage();
  await external.goto('/');
  const concurrent = JSON.stringify([...sites].reverse());
  await localData(external, 'sites.json', concurrent);
  await publish.click();
  await expect(page.getByText(/保存未确认/)).toBeVisible();
  expect(await localData(page, 'sites.json')).toBe(concurrent);
  await localData(external, 'sites.json', original);
  const writes = await page.evaluateHandle(() => {
    const state = { count: 0, fail: true };
    // Chromium stages OPFS writes and atomically renames the temporary file.
    const proto = FileSystemFileHandle.prototype as FileSystemFileHandle & {
      move(directory: FileSystemDirectoryHandle, name: string): Promise<void>;
    };
    const move = proto.move;
    proto.move = async function (directory, name) {
      if (name === 'sites.json' && state.fail) throw new Error('模拟磁盘写入失败');
      await move.call(this, directory, name);
      if (name === 'sites.json') state.count++;
    };
    return state;
  });
  await publish.click();
  await expect(page.getByText(/模拟磁盘写入失败/)).toBeVisible();
  expect(await localData(page, 'sites.json')).toBe(original);
  await writes.evaluate((state) => {
    state.fail = false;
  });
  await publish.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page.getByText('已公开 2 项')).toBeVisible();
  expect(await writes.evaluate((state) => state.count)).toBe(1);
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(
    sites.map((s) => (selected.some((t) => t.id === s.id) ? { ...s, hidden: false } : s)),
  );
});

test('edits and reorders native website entries in an isolated local repository', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, 'The CMS displays table columns on desktop.');
  test.setTimeout(70000);
  const files = await openLocalEditor(page);
  const hidden = sites.filter((s) => s.hidden);
  const first = hidden[0];
  // Give the virtualized grid room to render the complete result set.
  await page.setViewportSize({ width: 1520, height: (sites.length + 5) * 60 });
  const rows = page
    .getByRole('grid')
    .getByRole('row')
    .filter({ has: page.getByRole('gridcell') });
  await expect(rows).toHaveCount(hidden.length);
  expect(
    await rows.evaluateAll((rs) =>
      rs.map((r) => r.querySelectorAll('[role="gridcell"]')[1].textContent?.trim()),
    ),
  ).toEqual(hidden.map((s) => s.title));
  await page.setViewportSize({ width: 1520, height: 960 });
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await filter.click();
  await expect(page.getByRole('menuitemcheckbox', { name: '只看隐藏' })).toBeChecked();
  await page.screenshot({ path: testInfo.outputPath('hidden-sites.png') });
  await page.keyboard.press('Escape');
  await page.getByRole('row', { name: first.title, exact: true }).click();
  const title = first.title + '（本地预览）';
  await page.getByRole('textbox', { name: '网站名称' }).fill(title);
  await expect(page.frameLocator('iframe').locator('.website-card h3')).toHaveText(title);
  // Nested controls are mounted lazily as they enter the editor's scrollport.
  await page.setViewportSize({ width: 1520, height: 2200 });
  await expect(page.getByLabel(/用途匹配度|可信度|便利度/)).toHaveCount(0);
  const note = page.getByRole('textbox', { name: '点评', exact: true });
  await expect(note).toBeVisible();
  await note.fill('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(note).toHaveAttribute('aria-invalid', 'true');
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(sites);
  const updatedRating = { ...first.rating, note: '本地预览点评' };
  await note.fill(updatedRating.note);
  const tier = siteTiers.find((t) => t !== first.tier)!;
  await page
    .getByRole('radiogroup', { name: /推荐档位/ })
    .getByRole('radio', { name: tierLabels[tier], exact: true })
    .click();
  const preview = page.frameLocator('iframe').locator('.site-tier');
  await expect(preview).toHaveAttribute('data-tier', tier);
  await expect(preview.locator('.tier-hint-note')).toHaveText(updatedRating.note);
  await page.setViewportSize({ width: 1520, height: 960 });
  await page.screenshot({ path: testInfo.outputPath('site-preview.png') });

  const expected = structuredClone(sites);
  const external = await page.context().newPage();
  await external.goto('/');
  const meta = JSON.parse(files['src/data/navigation.json']);
  meta.categories[0].name += '（外部）';
  const metadata = JSON.stringify(meta);
  await localData(external, 'navigation.json', metadata);

  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  const saved = async () => JSON.parse(await localData(page, 'sites.json'));
  expected.find((s) => s.id === first.id)!.title = title;
  expected.find((s) => s.id === first.id)!.rating = updatedRating;
  expected.find((s) => s.id === first.id)!.tier = tier;
  await expect(filter).toBeVisible();
  await expect(async () => expect(await saved()).toEqual(expected)).toPass({ timeout: 5000 });
  await expect(
    page.getByRole('row', { name: title, exact: true }).locator('[data-key="tier"]'),
  ).toHaveText(tierLabels[tier]);
  await page.getByRole('row', { name: title, exact: true }).click();
  await page.getByRole('switch', { name: '隐藏此卡片' }).click();
  await save.click();
  expected.find((s) => s.id === first.id)!.hidden = false;
  await expect(filter).toBeVisible();
  await expect(async () => expect(await saved()).toEqual(expected)).toPass({ timeout: 5000 });
  await page.reload();
  // The OPFS picker fixture always clears its stored grant on reload, so the
  // automatic sign-in fails and the local repository must be selected again.
  await page.getByRole('button', { name: 'Work with Local Repository' }).click();
  await expect(filter).toBeVisible();
  await filter.click();
  await page.getByRole('menuitemcheckbox', { name: '只看隐藏' }).click();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1520, height: (sites.length + 5) * 60 });
  await expect(rows).toHaveCount(expected.length);
  await filter.click();
  await page.getByRole('menuitemcheckbox', { name: '只看公开' }).click();
  await page.keyboard.press('Escape');
  await expect(rows).toHaveCount(expected.filter((s) => !s.hidden).length);
  await filter.click();
  await page.getByRole('menuitemcheckbox', { name: '只看公开' }).click();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1520, height: 960 });
  await page.getByRole('button', { name: 'Reorder Entries' }).click();
  await page
    .getByRole('row')
    .filter({ has: page.getByRole('gridcell', { name: expected[1].title, exact: true }) })
    .getByRole('button', { name: 'Move Up' })
    .click();
  await page.getByRole('button', { name: 'Done Reordering Entries' }).click();
  [expected[0], expected[1]] = [expected[1], expected[0]];
  await expect(filter).toBeVisible();
  await expect(async () => expect(await saved()).toEqual(expected)).toPass({ timeout: 5000 });
  expect(await localData(page, 'navigation.json')).toBe(metadata);
  expect(await localData(page, 'site-config.json')).toBe(files['src/data/site-config.json']);
  await page.getByRole('treeitem', { name: /^设置/ }).click();
  await page.getByText('导航分类', { exact: true }).click();
  await expect(
    page.getByText('分类列表（保留原 ID，勿随意重编号）', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('textbox', { name: /站长每日推荐/ })).toHaveCount(0);
  expect(JSON.parse(await localData(page, 'navigation.json'))).toEqual(meta);
  await page.getByRole('button', { name: 'Cancel Editing' }).click();
  expect(await saved()).toEqual(expected);
  await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  await page.getByRole('row', { name: expected[0].title, exact: true }).click();
  await page.getByRole('textbox', { name: '网站名称' }).fill('并发保护验证');
  const other = expected.find((s) => s.id !== first.id)!;
  other.description += '（并发编辑）';
  await localData(external, 'sites.json', JSON.stringify(expected));
  await save.click();
  await expect(page.getByRole('alertdialog')).toContainText('本地目录已被其他编辑修改');
  expect(await saved()).toEqual(expected);
});

test('a new local draft shows its own tier only after saving', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The CMS table is a desktop view.');
  await openLocalEditor(page);
  await page.setViewportSize({ width: 1600, height: 2300 });
  const source = sites.find((site) => site.hidden && site.rating?.note)!;
  await page.getByRole('row', { name: source.title, exact: true }).click();
  await page.getByRole('button', { name: /show editor options/i }).click();
  await page.getByRole('menuitem', { name: /duplicate/i }).click();
  await expect(page).toHaveURL(/new/);
  const title = source.title + ' (local draft)';
  await page.getByRole('textbox', { name: '网站名称' }).fill(title);
  await page.getByRole('textbox', { name: '稳定 ID', exact: true }).fill('local-tier-draft');
  const tier = source.tier === 'editor' ? 'backup' : 'editor';
  await page
    .getByRole('radiogroup', { name: /推荐档位/ })
    .getByRole('radio', { name: tierLabels[tier], exact: true })
    .click();
  await expect(page.frameLocator('iframe').locator('.site-tier')).toHaveAttribute(
    'data-tier',
    tier,
  );
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(sites);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('row', { name: title, exact: true }).locator('[data-key="tier"]'),
  ).toHaveText(tierLabels[tier]);
  const saved = JSON.parse(await localData(page, 'sites.json'));
  expect(saved.filter((s: { id: string }) => s.id !== 'local-tier-draft')).toEqual(sites);
  const draft = saved.find((s: { id: string }) => s.id === 'local-tier-draft');
  expect(draft).not.toHaveProperty('cmsScore');
  expect(draft.tier).toBe(tier);
  expect(draft.rating).toEqual({ note: source.rating.note });
});

test('reorders matching sites in their original slots across searches and filters', async ({
  page,
  isMobile,
}, testInfo) => {
  test.setTimeout(75000);
  // Each move crosses at least one nonmatching row until the full-list regression.
  const expected = ['Hit A', 'Hit B', 'Else C', 'Else D', 'Else E', 'Hit F'].map((title, i) => ({
    ...sites[0],
    id: 'fixture-' + i,
    description: '',
    category: 'Local',
    url: 'https://example.test/' + i,
    title,
    hidden: i === 0 || i === 3 || i === 5,
  }));
  await openLocalEditor(page, expected);
  const collection = page.getByRole('treeitem', { name: /^网站条目/ });
  if (isMobile) await collection.click();
  const query = page.getByLabel('搜索网站条目');
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  const reorder = page.getByRole('button', { name: 'Reorder Entries', exact: true });
  const done = page.getByRole('button', { name: 'Done Reordering Entries' });
  const toggleHidden = async () => {
    await filter.click();
    await page.getByRole('menuitemcheckbox', { name: '只看隐藏' }).click();
    await page.keyboard.press('Escape');
  };
  const saved = async () => JSON.parse(await localData(page, 'sites.json'));
  const move = async (slots: number[], term: string) => {
    await query.fill(term);
    await reorder.click();
    const rows = page
      .getByRole('row')
      .filter({ has: page.getByRole('button', { name: 'Move Up' }) });
    await expect(rows).toHaveCount(slots.length);
    for (const [index, slot] of slots.entries())
      await expect(rows.nth(index)).toContainText(expected[slot].title);
    await expect(rows.first().getByRole('button', { name: 'Move Up' })).toBeDisabled();
    await expect(rows.last().getByRole('button', { name: 'Move Down' })).toBeDisabled();
    await expect(done).toBeDisabled();
    await rows.nth(1).getByRole('button', { name: 'Move Up' }).click();
    await done.click();
    const [a, b] = slots;
    [expected[a], expected[b]] = [expected[b], expected[a]];
    await expect(query).toHaveValue(term);
    await expect.poll(saved).toEqual(expected);
  };
  await move([0, 3, 5], '');
  await move([3, 5], 'hIT');
  await page.screenshot({ path: testInfo.outputPath('filtered-site-order.png') });
  await toggleHidden();
  await move([1, 3, 5], 'Hit');
  await query.fill('absent search value');
  await expect(reorder).toBeDisabled();
  await query.fill('fixture-2');
  await expect(reorder).toBeDisabled();
  await query.fill('');
  await reorder.click();
  await page.getByRole('button', { name: 'Move Down' }).first().click();
  await page.getByRole('button', { name: 'Cancel Reordering Entries' }).click();
  await expect.poll(saved).toEqual(expected);
  await move([0, 1, 2, 3, 4, 5], '');
  await page.reload();
  // The OPFS picker fixture always clears its stored grant on reload. Wait for
  // login instead of mistaking the transient restored editor for a ready session.
  await page.getByRole('button', { name: 'Work with Local Repository' }).click();
  if (isMobile) {
    await expect(collection.or(reorder)).toBeVisible();
    if (await collection.isVisible()) await collection.click();
  }
  await reorder.click();
  const cells = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Move Up' }) });
  await expect(cells).toHaveCount(expected.length);
  for (const [index, site] of expected.entries())
    await expect(cells.nth(index)).toContainText(site.title);
});

test('shows the loaded editor when a queued entrance transition finishes late', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The CMS table is a desktop view.');
  // Browsers run a view transition's update callback on a later frame. Hold
  // the entrance page's first "backwards" update until the site data is ready,
  // which is the order CI produced when cached data loaded before that frame.
  await page.addInitScript(() => {
    const start = document.startViewTransition.bind(document);
    let held = false;
    document.startViewTransition = ((options: StartViewTransitionOptions) => {
      if (held || options?.types?.[0] !== 'backwards') return start(options);
      held = true;
      const finished = new Promise<void>((resolve) => {
        (window as unknown as { releaseEntrance: () => void }).releaseEntrance = resolve;
      }).then(() => options.update?.());
      return {
        ready: finished,
        finished,
        updateCallbackDone: finished,
        skipTransition() {},
      } as unknown as ViewTransition;
    }) as typeof document.startViewTransition;
  });
  const ready = page.waitForEvent('console', (message) =>
    message.text().includes('The site data is ready'),
  );
  await openLocalEditor(page);
  await ready;
  await page.evaluate(() =>
    (window as unknown as { releaseEntrance: () => void }).releaseEntrance(),
  );
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
  const first = sites.find((s) => s.hidden)!;
  await expect(page.getByRole('row', { name: first.title, exact: true })).toBeVisible();
});
