import { expect, test } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { localData, openLocalEditor } from './helpers/cms';

test('CMS bulk move and ordinary edits save risk cards without a recommendation tier', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'The CMS grid workflow is verified on desktop.');
  const fixture = structuredClone(
    sites.filter((site) => ['poe2db', 'poe2-price-patch'].includes(site.id)),
  );
  await openLocalEditor(page, fixture);
  await page.setViewportSize({ width: 1600, height: 2600 });
  await page.getByRole('button', { name: 'Filter', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: '只看隐藏' }).click();
  await page.keyboard.press('Escape');
  const safe = fixture.find((site) => site.id === 'poe2db')!;
  await page.getByRole('row', { name: safe.title, exact: true }).getByRole('checkbox').click();
  await page.getByRole('combobox', { name: '移至主用途' }).selectOption('ban-risk');
  await page.getByRole('button', { name: '移组所选（1）' }).click();
  await expect(page.getByText('已移组 1 项', { exact: true })).toBeVisible();
  const expected = fixture.map((site) => {
    if (site.id !== safe.id) return site;
    const { tier: _tier, homeGroup: _homeGroup, ...rest } = site;
    return { ...rest, primaryPurpose: 'ban-risk' };
  });
  expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(expected);
  await page.getByRole('link', { name: safe.title, exact: true }).click();
  await expect(page.frameLocator('iframe').locator('.site-ban-risk')).toHaveAttribute(
    'aria-label',
    '封号风险',
  );
  await expect(page.frameLocator('iframe').locator('[data-tier]')).toHaveCount(0);
  await page.getByRole('textbox', { name: '网站名称' }).fill('本地风险条目');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
  await expect(async () => {
    expect(JSON.parse(await localData(page, 'sites.json'))).toEqual(
      expected.map((site) => (site.id === safe.id ? { ...site, title: '本地风险条目' } : site)),
    );
  }).toPass({ timeout: 5000 });
});
