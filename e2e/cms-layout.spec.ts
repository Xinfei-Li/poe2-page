import { expect, test } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { localData, openLocalEditor } from './helpers/cms';

test('keeps restored columns and collection controls usable on desktop and mobile', async ({
  page,
  isMobile,
}) => {
  await openLocalEditor(page);
  if (isMobile) await page.getByRole('treeitem', { name: /网站条目/ }).click();
  const purpose = page.getByLabel('整理主用途');
  await expect(purpose).toBeVisible();
  expect(
    await purpose.evaluate(
      (select) =>
        select.closest('[role="toolbar"]') ===
        document.querySelector('[aria-label="搜索网站条目"]')?.closest('[role="toolbar"]'),
    ),
  ).toBe(true);
  for (const control of [
    purpose,
    page.getByLabel('搜索网站条目'),
    page.getByRole('button', { name: 'Filter', exact: true }),
    page.getByRole('button', { name: 'Sort', exact: true }),
  ]) {
    await expect(control).toBeVisible();
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    const toolbar = (await purpose.locator('xpath=ancestor::*[@role="toolbar"]').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(toolbar.y + toolbar.height);
  }
  if (!isMobile) {
    expect(
      (await page.getByRole('columnheader').allTextContents())
        .map((s) => s.replace(/arrow_upward|arrow_downward/g, '').trim())
        .filter(Boolean),
    ).toEqual([
      '网站名称',
      '加入日期',
      '首页主用途',
      '分类标签',
      '用途主题（多选）',
      '网站语言（简/繁/英）',
      '隐藏',
      '完整网址',
      '推荐档位',
    ]);
  }
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await expect(page.getByRole('menuitemcheckbox', { name: '只看隐藏' })).toBeChecked();
});

test('reordered fields preserve recorded scopes and the existing default when saving', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Field layout and right-side preview are checked on desktop.');
  test.setTimeout(60000);
  const source = sites.find((site) => site.hidden && site.features?.length)!;
  const variants = ['universal', 'global', 'china', 'unknown', undefined];
  const catalog = variants.map((serverScope, index) => {
    const site = {
      ...source,
      id: `scope-compat-${index}`,
      title: `区服兼容 ${index}`,
      url: `https://example.com/scope-${index}`,
      serverScope: serverScope as string,
    };
    if (serverScope === undefined) delete (site as Partial<typeof site>).serverScope;
    return site;
  });
  await openLocalEditor(page, catalog);
  await page.setViewportSize({ width: 1520, height: 3600 });
  const expected = structuredClone(catalog);
  for (const [index, site] of catalog.entries()) {
    await page.getByRole('link', { name: site.title, exact: true }).click();
    const scope = page.getByRole('radiogroup', { name: '适用区服', exact: true });
    await expect(scope.getByRole('radio', { name: '(None)', exact: true })).toHaveCount(0);
    await expect(scope.getByRole('radio', { name: '待核实（未填写）', exact: true })).toBeVisible();
    await expect(scope.getByRole('radio', { name: '待核实', exact: true })).toBeVisible();
    if (site.serverScope === undefined) {
      // The original CMS config fills missing scopes with its existing unknown default.
      await expect(scope.getByRole('radio', { name: '待核实', exact: true })).toBeChecked();
      expected[index].serverScope = 'unknown';
    }
    await expect(page.getByRole('textbox', { name: '点评', exact: true })).toBeVisible();
    const features = page.getByRole('group', { name: /特点摘要.*Field/ });
    await expect(features.getByRole('textbox', { name: '特点', exact: true })).toHaveCount(0);
    await expect(features).toContainText(source.features![0]);
    const commonFields = [
      page.getByRole('textbox', { name: '网站名称', exact: true }),
      page.getByRole('textbox', { name: '网站网址', exact: true }),
      page.getByRole('textbox', { name: '简短描述', exact: true }),
      page.getByRole('combobox', { name: '首页主用途', exact: true }),
      page.getByRole('combobox', { name: '用途标签', exact: true }),
      page.getByRole('switch', { name: '隐藏此卡片', exact: true }),
    ];
    const positions = await Promise.all(
      commonFields.map(async (field) => (await field.boundingBox())!.y),
    );
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    const id = page.getByRole('textbox', { name: '稳定 ID', exact: true });
    await expect(id).toHaveValue(site.id);
    expect((await id.boundingBox())!.y).toBeGreaterThan(positions.at(-1)!);
    expected[index].title += '（已核对）';
    await commonFields[0].fill(expected[index].title);
    await expect(page.frameLocator('iframe').locator('.website-card h3')).toHaveText(
      expected[index].title,
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('row', { name: expected[index].title, exact: true })).toBeVisible();
    await expect
      .poll(async () => JSON.parse(await localData(page, 'sites.json')))
      .toEqual(expected);
  }
});
