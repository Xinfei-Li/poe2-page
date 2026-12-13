import { expect, test, type Page } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { localData, openLocalEditor } from './helpers/cms';
import { openGithubFixture } from './helpers/cms-github';

async function dragBefore(page: Page, from: string, to: string) {
  const handle = page.getByRole('button', { name: '排序：' + from, exact: true });
  const target = page.getByRole('row', { name: to, exact: true });
  // Raw mouse events do not wait for the CMS entrance transition to release
  // pointer hits. A trial click performs actionability checks without clicking.
  await handle.click({ trial: true });
  const start = (await handle.boundingBox())!;
  const end = (await target.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, end.y + 8, { steps: 8 });
  await expect(target).toHaveAttribute('data-order-drop', 'before');
  await page.mouse.up();
}

test('drags in the ordinary list, persists positions, and opens only the title', async ({
  page,
  isMobile,
}, info) => {
  const catalog = sites.slice(0, 5).map((site, index) => ({
    ...site,
    title: 'Inline ' + index,
    id: 'inline-' + index,
    hidden: index !== 1,
    position: 40 + index,
  }));
  await openLocalEditor(page, catalog);
  if (isMobile) await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  await expect(page.getByRole('button', { name: 'Reorder Entries', exact: true })).toHaveCount(0);
  const save = page.getByRole('button', { name: '保存排序', exact: true });
  await expect(page.getByRole('link', { name: 'Inline 0', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '排序：Inline 0', exact: true }).click({ trial: true });
  await page.screenshot({ path: info.outputPath('inline-list.png') });
  await dragBefore(page, 'Inline 2', 'Inline 0');
  await expect(save).toBeVisible();
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(catalog);
  await expect(page.getByRole('link', { name: 'Inline 2', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('inline-dragged.png') });
  await save.click();
  const expected = structuredClone(catalog);
  [expected[0], expected[2]] = [expected[2], expected[0]];
  expected[0].position = 0;
  expected[2].position = 2;
  await expect(page.getByText('排序已保存', { exact: true })).toBeVisible();
  await expect.poll(async () => JSON.parse(await localData(page, 'sites.json'))).toEqual(expected);
  await page
    .getByRole('row', { name: 'Inline 2', exact: true })
    .click({ position: { x: 2, y: 2 } });
  await expect(page.getByRole('textbox', { name: '网站名称', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Inline 2', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '网站名称', exact: true })).toHaveValue(
    'Inline 2',
  );
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => {})),
    ),
  );
  await page.screenshot({ path: info.outputPath('inline-title-detail.png') });
  for (const name of ['inline-list', 'inline-dragged', 'inline-title-detail']) {
    await info.attach(name, { path: info.outputPath(name + '.png'), contentType: 'image/png' });
  }
});

test('reports success only after the local save has completed', async ({ page, isMobile }) => {
  const catalog = sites.slice(0, 3).map((site, index) => ({
    ...site,
    id: 'durable-' + index,
    title: 'Durable ' + index,
    hidden: true,
    position: 40 + index,
  }));
  await openLocalEditor(page, catalog);
  if (isMobile) await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  await page.evaluate(() => {
    const prototype = FileSystemFileHandle.prototype as FileSystemFileHandle & {
      move(directory: FileSystemDirectoryHandle, name: string): Promise<void>;
    };
    const move = prototype.move;
    prototype.move = async function (directory, name) {
      if (name !== 'sites.json') return move.call(this, directory, name);
      // Hold both sides of the real native write. This proves that the status
      // waits for completion without replacing the filesystem or simulating it.
      document.body.dataset.testSaveStage = 'staged';
      await new Promise<void>((resolve) =>
        document.addEventListener('test-continue-write', () => resolve(), { once: true }),
      );
      await move.call(this, directory, name);
      document.body.dataset.testSaveStage = 'persisted';
      await new Promise<void>((resolve) =>
        document.addEventListener('test-complete-save', () => resolve(), { once: true }),
      );
    };
  });
  await page.getByRole('button', { name: '排序：Durable 1', exact: true }).press('ArrowUp');
  const save = page.getByRole('button', { name: '保存排序', exact: true });
  const success = page.getByText('排序已保存', { exact: true });
  await save.click();
  await expect(page.locator('body')).toHaveAttribute('data-test-save-stage', 'staged');
  await expect(page.getByText('正在保存排序…', { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(success).toHaveCount(0);
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(catalog);
  await page.evaluate(() => document.dispatchEvent(new Event('test-continue-write')));
  await expect(page.locator('body')).toHaveAttribute('data-test-save-stage', 'persisted');
  const expected = structuredClone(catalog);
  [expected[0], expected[1]] = [expected[1], expected[0]];
  expected[0].position = 0;
  expected[1].position = 1;
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(expected);
  await expect(success).toHaveCount(0);
  await expect(save).toBeDisabled();
  await page.evaluate(() => document.dispatchEvent(new Event('test-complete-save')));
  await expect(success).toBeVisible();
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(expected);
});

test('keeps grouped rows and rejects stale local saves', async ({ page, isMobile }) => {
  const catalog = sites.slice(0, 4).map((site, index) => ({
    ...site,
    id: 'group-' + index,
    title: 'Group ' + index,
    hidden: true,
    primaryPurpose: index % 2 ? 'trade' : 'filters',
  }));
  await openLocalEditor(page, catalog);
  if (isMobile) await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await page.getByRole('menuitemradio', { name: '首页主用途', exact: true }).click();
  await page.keyboard.press('Escape');
  const handle = page.getByRole('button', { name: '排序：Group 2', exact: true });
  await handle.click({ trial: true });
  const box = (await handle.boundingBox())!;
  const other = (await page.getByRole('row', { name: 'Group 1', exact: true }).boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await expect(page.locator('body')).toHaveClass(/site-order-dragging/);
  await page.mouse.move(box.x + 10, other.y + 8, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: '保存排序', exact: true })).toBeHidden();
  await handle.press('ArrowUp');
  await page.getByRole('button', { name: '取消排序', exact: true }).click();
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(catalog);
  await handle.press('ArrowUp');
  await page.getByRole('button', { name: '保存排序', exact: true }).click();
  const expected = structuredClone(catalog);
  [expected[0], expected[2]] = [expected[2], expected[0]];
  expected[0].position = 0;
  expected[2].position = 2;
  await expect(page.getByText('排序已保存', { exact: true })).toBeVisible();
  await expect.poll(async () => JSON.parse(await localData(page, 'sites.json'))).toEqual(expected);
  await page.getByRole('button', { name: '排序：Group 0', exact: true }).press('ArrowUp');
  const external = await page.context().newPage();
  await external.goto('/');
  expected[1].description += ' Concurrent update';
  await localData(external, 'sites.json', JSON.stringify(expected));
  await page.getByRole('button', { name: '保存排序', exact: true }).click();
  await expect(page.getByText(/保存未确认：.*本地目录已被其他编辑修改/)).toBeVisible();
  expect(JSON.parse(await localData(external, 'sites.json'))).toEqual(expected);
  await page.getByRole('button', { name: '取消排序', exact: true }).click();
});

test('browser history discards an unsaved preview without locking navigation', async ({
  page,
  isMobile,
}) => {
  const catalog = sites.slice(0, 3).map((site, index) => ({
    ...site,
    id: 'history-' + index,
    title: 'History ' + index,
    hidden: true,
  }));
  await openLocalEditor(page, catalog);
  if (isMobile) await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  await page.getByRole('button', { name: '排序：History 1', exact: true }).press('ArrowUp');
  await expect(page.getByRole('button', { name: '保存排序', exact: true })).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#/collections/directory';
  });
  await expect(page.getByText('导航分类', { exact: true })).toBeVisible();
  if (isMobile)
    await page.evaluate(() => {
      location.hash = '#/collections/sites';
    });
  else await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  await expect(page.getByRole('link', { name: 'History 0', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '保存排序', exact: true })).toBeHidden();
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(catalog);
});

test('saves one GitHub commit and keeps a rejected order pending', async ({
  page,
  baseURL,
  isMobile,
}) => {
  test.skip(
    isMobile,
    'GitHub transaction is identical on mobile; touch has a separate regression.',
  );
  const catalog = sites.slice(0, 3).map((site, index) => ({
    ...site,
    id: 'github-' + index,
    title: 'GitHub ' + index,
    hidden: true,
  }));
  const fixture = await openGithubFixture(page, baseURL!, catalog);
  await page.getByRole('button', { name: '排序：GitHub 1', exact: true }).press('ArrowUp');
  await page.getByRole('button', { name: '保存排序', exact: true }).click();
  const expected = structuredClone(catalog);
  [expected[0], expected[1]] = [expected[1], expected[0]];
  expected[0].position = 0;
  expected[1].position = 1;
  await expect(page.getByText('排序已保存', { exact: true })).toBeVisible();
  expect(fixture.commits).toBe(1);
  expect(fixture.written).toEqual(expected);
  fixture.reject = true;
  await page.getByRole('button', { name: '排序：GitHub 0', exact: true }).press('ArrowUp');
  await page.getByRole('button', { name: '保存排序', exact: true }).click();
  await expect(page.getByText(/保存未确认：/)).toBeVisible();
  expect(fixture.commits).toBe(1);
  expect(fixture.written).toEqual(expected);
  await page.getByRole('button', { name: '取消排序', exact: true }).click();
});

test('touch handle reorders without opening the editor', async ({ page, context, isMobile }) => {
  test.skip(!isMobile, 'Exercises native touch pointer events at phone width.');
  const catalog = sites.slice(0, 3).map((site, index) => ({
    ...site,
    id: 'touch-' + index,
    title: 'Touch ' + index,
    hidden: true,
  }));
  await openLocalEditor(page, catalog);
  await page.getByRole('treeitem', { name: /^网站条目/ }).click();
  const handle = page.getByRole('button', { name: '排序：Touch 1', exact: true });
  // CDP touch does not perform Playwright locator actionability checks. Wait
  // until the native page entrance transition stops intercepting pointer hits.
  await expect
    .poll(() =>
      handle.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === element;
      }),
    )
    .toBe(true);
  const start = (await handle.boundingBox())!;
  const target = (await page.getByRole('row', { name: 'Touch 0', exact: true }).boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const x = start.x + start.width / 2;
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: start.y + start.height / 2 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x, y: target.y + 8 }],
  });
  await expect(page.getByRole('row', { name: 'Touch 0', exact: true })).toHaveAttribute(
    'data-order-drop',
    'before',
  );
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: '保存排序', exact: true }).click();
  const expected = structuredClone(catalog);
  [expected[0], expected[1]] = [expected[1], expected[0]];
  expected[0].position = 0;
  expected[1].position = 1;
  await expect(page.getByText('排序已保存', { exact: true })).toBeVisible();
  await expect.poll(async () => JSON.parse(await localData(page, 'sites.json'))).toEqual(expected);
  await expect(page.getByRole('textbox', { name: '网站名称', exact: true })).toHaveCount(0);
});
