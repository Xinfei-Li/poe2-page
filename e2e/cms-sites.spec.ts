import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sites from '../src/data/sites.json' with { type: 'json' };
import { ratingScore } from '../src/scripts/rating.ts';

async function localData(page: Page, name: string, value?: string) {
  return page.evaluate(
    async ({ name, value }) => {
      let dir = await navigator.storage.getDirectory();
      for (const sub of ['poe2-page', 'src', 'data']) dir = await dir.getDirectoryHandle(sub);
      const handle = await dir.getFileHandle(name);
      if (value !== undefined) {
        const writer = await handle.createWritable();
        await writer.write(value);
        await writer.close();
      }
      return (await handle.getFile()).text();
    },
    { name, value },
  );
}

async function openLocalEditor(page: Page, catalog?: typeof sites) {
  await page.addInitScript(() => {
    // The headless picker returns an OPFS directory, not an OS picker grant.
    // Select it again after reload instead of restoring a persisted picker grant.
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      return put.call(this, value instanceof FileSystemDirectoryHandle ? null : value, key);
    };
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('poe2-page');
  });
  await page.goto('/admin/editor.html', { waitUntil: 'domcontentloaded' });
  const files = Object.fromEntries(
    await Promise.all(
      [
        'src/data/sites.json',
        'src/data/navigation.json',
        'src/data/site-config.json',
        'public/admin/config.yml',
      ].map(async (path) => [path, await readFile(path, 'utf8')]),
    ),
  );
  if (catalog) files['src/data/sites.json'] = JSON.stringify(catalog);
  await page.evaluate(async (files) => {
    const root = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle('poe2-page', { create: true });
    await root.getDirectoryHandle('.git', { create: true });
    for (const [path, text] of Object.entries(files)) {
      const parts = path.split('/');
      let dir = root;
      for (const sub of parts.slice(0, -1))
        dir = await dir.getDirectoryHandle(sub, { create: true });
      const writer = await (
        await dir.getFileHandle(parts.at(-1)!, { create: true })
      ).createWritable();
      await writer.write(text);
      await writer.close();
    }
  }, files);
  await page.getByRole('button', { name: 'Work with Local Repository' }).click();
  return files;
}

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
    ['完整网址', hidden.map((s) => s.url)],
    ['评分（十分制）', hidden.map((s) => ratingScore(s.rating))],
  ] as const) {
    const header = grid.getByRole('columnheader', { name: new RegExp(column) });
    for (let direction = 0; direction < 2; direction++) {
      await header.click();
      const ascending = (await header.getAttribute('aria-sort')) === 'ascending';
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
    grid
      .getByRole('row', { name: selected[0].title, exact: true })
      .locator('[data-key="cmsScore"]'),
  ).toHaveText(String(ratingScore(selected[0].rating)));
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
  await page
    .getByRole('group', { name: /编辑初评/ })
    .getByRole('button', { name: 'Expand' })
    .click();
  const fit = page.getByLabel('用途匹配度', { exact: true });
  await fit.fill('');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(fit).toHaveAttribute('aria-invalid', 'true');
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(sites);
  await fit.fill('4');
  const updatedRating = { ...first.rating, fit: 4 };
  await expect(page.frameLocator('iframe').locator('.site-rating')).toHaveAttribute(
    'aria-label',
    '编辑评分 ' + ratingScore(updatedRating),
  );
  await page.setViewportSize({ width: 1520, height: 960 });
  await page.screenshot({ path: testInfo.outputPath('site-preview.png') });

  const expected = structuredClone(sites);
  const external = await page.context().newPage();
  await external.goto('/');
  const meta = JSON.parse(files['src/data/navigation.json']);
  meta.dailyPicksLabel = '3/10';
  const metadata = JSON.stringify(meta);
  await localData(external, 'navigation.json', metadata);

  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  const saved = async () => JSON.parse(await localData(page, 'sites.json'));
  expected.find((s) => s.id === first.id)!.title = title;
  expected.find((s) => s.id === first.id)!.rating = updatedRating;
  await expect(filter).toBeVisible();
  await expect(async () => expect(await saved()).toEqual(expected)).toPass({ timeout: 5000 });
  await expect(
    page.getByRole('row', { name: title, exact: true }).locator('[data-key="cmsScore"]'),
  ).toHaveText(String(ratingScore(updatedRating)));
  await page.getByRole('row', { name: title, exact: true }).click();
  await page.getByRole('switch', { name: '隐藏此卡片' }).click();
  await save.click();
  expected.find((s) => s.id === first.id)!.hidden = false;
  await expect(filter).toBeVisible();
  await expect(async () => expect(await saved()).toEqual(expected)).toPass({ timeout: 5000 });
  await page.reload();
  const localLogin = page.getByRole('button', { name: 'Work with Local Repository' });
  await expect(filter.or(localLogin)).toBeVisible();
  if (await localLogin.isVisible()) await localLogin.click();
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
  await page.getByText('导航分类与推荐标注', { exact: true }).click();
  const progress = page.getByRole('textbox', { name: /站长每日推荐进度标注/ });
  await expect(progress).toHaveValue(meta.dailyPicksLabel);
  await progress.fill('4/10');
  await save.click();
  await expect(page.getByRole('treeitem', { name: /^网站条目/ })).toBeVisible();
  expect(JSON.parse(await localData(page, 'navigation.json'))).toEqual({
    ...meta,
    dailyPicksLabel: '4/10',
  });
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

test('a new local draft shows its own score only after saving', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The CMS table is a desktop view.');
  await openLocalEditor(page);
  await page.setViewportSize({ width: 1600, height: 2300 });
  const source = sites.find((site) => site.hidden && site.rating.fit)!;
  await page.getByRole('row', { name: source.title, exact: true }).click();
  await page.getByRole('button', { name: /show editor options/i }).click();
  await page.getByRole('menuitem', { name: /duplicate/i }).click();
  await expect(page).toHaveURL(/new/);
  const title = source.title + ' (local draft)';
  await page.getByRole('textbox', { name: '网站名称' }).fill(title);
  await page.getByRole('textbox', { name: /站点唯一 ID/ }).fill('local-score-draft');
  const group = page.getByRole('group', { name: /编辑初评/ });
  await group.getByRole('button', { name: 'Expand' }).click();
  const fit = source.rating.fit === 1 ? 5 : 1;
  await page.getByLabel('用途匹配度', { exact: true }).fill(String(fit));
  const score = String(ratingScore({ ...source.rating, fit }));
  await expect(page.frameLocator('iframe').locator('.site-rating')).toHaveAttribute(
    'aria-label',
    '编辑评分 ' + score,
  );
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(sites);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('row', { name: title, exact: true }).locator('[data-key="cmsScore"]'),
  ).toHaveText(score);
  const saved = JSON.parse(await localData(page, 'sites.json'));
  expect(saved.filter((s: { id: string }) => s.id !== 'local-score-draft')).toEqual(sites);
  expect(saved.find((s: { id: string }) => s.id === 'local-score-draft')).not.toHaveProperty(
    'cmsScore',
  );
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
  const login = page.getByRole('button', { name: 'Work with Local Repository' });
  await expect(query.or(login)).toBeVisible();
  if (await login.isVisible()) await login.click();
  if (isMobile && (await collection.isVisible())) await collection.click();
  await reorder.click();
  const cells = page
    .getByRole('row')
    .filter({ has: page.getByRole('button', { name: 'Move Up' }) });
  await expect(cells).toHaveCount(expected.length);
  for (const [index, site] of expected.entries())
    await expect(cells.nth(index)).toContainText(site.title);
});
