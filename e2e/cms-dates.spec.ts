import { expect, test } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { localData, openLocalEditor } from './helpers/cms';

test('sorts by added date in both directions without rewriting the catalog', async ({
  page,
  isMobile,
}, testInfo) => {
  const dates = ['2026-12-13', '2024-12-06', '2026-01-02', '2026-12-13'];
  const hidden = sites.filter((site) => site.hidden).slice(0, dates.length);
  const catalog = [
    ...hidden.map((site, index) => ({ ...site, addedAt: dates[index] })),
    { ...sites.find((site) => !site.hidden)!, addedAt: '2026-12-14' },
  ];
  await openLocalEditor(page, catalog);
  if (isMobile) await page.getByRole('treeitem', { name: /网站条目/ }).click();
  else await page.setViewportSize({ width: 1680, height: 960 });
  const original = await localData(page, 'sites.json');
  const grid = page.getByRole('grid');
  const rows = grid.getByRole('row').filter({ has: page.getByRole('gridcell') });
  const readTitles = () =>
    rows.evaluateAll((rs) => rs.map((row) => row.getAttribute('aria-label')));
  const header = grid.getByRole('columnheader', { name: '加入日期' });
  await expect(rows).toHaveCount(hidden.length);
  if (!isMobile) {
    await expect(header).toBeVisible();
    await expect(rows.locator('[data-key="addedAt"]')).toHaveCount(hidden.length);
    for (const [index, site] of hidden.entries()) {
      await expect(rows.filter({ hasText: site.title }).locator('[data-key="addedAt"]')).toHaveText(
        dates[index],
      );
    }
  }
  const filter = page.getByRole('button', { name: 'Filter', exact: true });
  await filter.click();
  await expect(page.getByRole('menuitemcheckbox', { name: '只看隐藏' })).toBeChecked();
  await page.keyboard.press('Escape');
  for (const direction of ['ascending', 'descending']) {
    if (isMobile) {
      await page.getByRole('button', { name: 'Sort', exact: true }).click();
      await page
        .getByRole('menuitemradio', {
          name: new RegExp(`加入日期.*${direction === 'ascending' ? 'old to new' : 'new to old'}`),
        })
        .click();
      await page.keyboard.press('Escape');
    } else {
      await header.click();
      await expect(header).toHaveAttribute('aria-sort', direction);
    }
    const expected = hidden
      .map((site, index) => ({ title: site.title, date: dates[index] }))
      .sort((a, b) =>
        direction === 'ascending' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
      );
    await expect
      .poll(async () => {
        const titles = await readTitles();
        return {
          titles: [...titles].sort(),
          dates: titles.map((title) => dates[hidden.findIndex((site) => site.title === title)]),
        };
      })
      .toEqual({
        titles: hidden.map((site) => site.title).sort(),
        dates: expected.map((site) => site.date),
      });
    const screenshot = testInfo.outputPath(`added-date-${direction}.png`);
    await page.screenshot({ path: screenshot });
    await testInfo.attach(`Added date ${direction}`, {
      path: screenshot,
      contentType: 'image/png',
    });
    expect(await localData(page, 'sites.json')).toBe(original);
    await expect(page.getByRole('button', { name: /^排序：/ }).first()).toBeDisabled();
  }
  await page.getByRole('button', { name: '目录顺序', exact: true }).click();
  await expect(page.getByRole('button', { name: /^排序：/ }).first()).toBeEnabled();
  await expect.poll(readTitles).toEqual(hidden.map((site) => site.title));
  expect(await localData(page, 'sites.json')).toBe(original);
});
