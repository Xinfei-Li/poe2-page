import { expect, test } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { primaryPurposeFor, topicGroups } from '../src/scripts/purposes.ts';
import { localData, openLocalEditor } from './helpers/cms';

test('SSR and hydrated homepage agree on six-purpose default counts', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: page.viewportSize()!,
  });
  const staticPage = await context.newPage();
  await staticPage.goto(baseURL!);
  await page.goto('/');
  await expect(page.locator('#favorites')).toBeAttached();
  for (const group of topicGroups) {
    const members = sites.filter(
      (site) =>
        !site.hidden &&
        site.section === 'websites' &&
        !site.homeGroup &&
        primaryPurposeFor(site as never) === group.key,
    );
    for (const target of [staticPage, page]) {
      const section = target.locator(`[data-purpose-group="${group.key}"]`);
      await expect(section.locator('.website-card')).toHaveCount(Math.min(6, members.length));
      await expect(section.locator('[data-expand-purpose]')).toHaveCount(
        members.length > 6 ? 1 : 0,
      );
    }
  }
  await expect(page.locator('[data-purpose-group] h3[id]')).toHaveText(
    topicGroups.map((group) => group.label),
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('purpose-home.png'), fullPage: true });
  await context.close();
});

test('independent expansion, hidden slots, six/seven, secondary topics and full search', async ({
  page,
}) => {
  const fixture = Array.from({ length: 22 }, (_, i) => ({
    ...sites[0],
    id: 'purpose-' + i,
    title: 'Purpose Fixture ' + i,
    url: 'https://example.org/' + i,
    homeGroup: undefined,
    section: 'websites',
    hidden: i === 0 || i === 8,
    primaryPurpose: i < 8 ? 'checking' : i < 15 ? 'trade' : 'character',
    topics: i < 8 ? ['price-check', 'builds'] : i < 15 ? ['market'] : ['builds'],
  }));
  await page.route('/', async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(
      /(<script[^>]*id="poe2-catalog-data"[^>]*>)[\s\S]*?(<\/script>)/,
      (_, a, b) => a + JSON.stringify(fixture) + b,
    );
    await route.fulfill({ response, body: html });
  });
  await page.goto('/');
  await expect(page.locator('#favorites')).toBeAttached();
  const checking = page.locator('[data-purpose-group="checking"]');
  const trade = page.locator('[data-purpose-group="trade"]');
  const character = page.locator('[data-purpose-group="character"]');
  await expect(checking.locator('.website-card')).toHaveCount(6);
  await expect(trade.locator('.website-card')).toHaveCount(6);
  await expect(trade.locator('[data-expand-purpose]')).toHaveCount(0);
  await expect(page.locator('[data-purpose-group="guides"]')).toHaveCount(0);
  await checking.getByRole('button', { name: '展开其余 1 个' }).click();
  await expect(checking.locator('.website-card')).toHaveCount(7);
  await expect(character.locator('.website-card')).toHaveCount(6);
  await character.getByRole('button', { name: '展开其余 1 个' }).click();
  await checking.getByRole('button', { name: '收起' }).click();
  await expect(checking.locator('.website-card')).toHaveCount(6);
  await expect(character.locator('.website-card')).toHaveCount(7);
  const ids = await page
    .locator('.website-card')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-site-id')));
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).not.toContain('purpose-0');
  expect(ids).not.toContain('purpose-8');
  if (await page.locator('#btn-toggle-topics').isVisible())
    await page.locator('#btn-toggle-topics').click();
  await page.locator('[data-group-filter="character"]').click();
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(14);
  await page.locator('[data-topic-filter="builds"]').click();
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(14);
  await page.locator('[data-group-filter="all"]').click();
  await page.locator('input[type="search"]').fill('Purpose Fixture');
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(20);
  await page.locator('input[type="search"]').fill('absent-site');
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(0);
  await expect(page.locator('#filter-summary')).toContainText('0');
});

test('CMS single and batch moves preserve unrelated records; group sorting persists and cancels', async ({
  page,
  isMobile,
}, testInfo) => {
  test.setTimeout(90000);
  const expected = Array.from({ length: 8 }, (_, i) => ({
    ...sites[0],
    id: 'cms-purpose-' + i,
    title: 'Group Site ' + i,
    url: 'https://example.org/' + i,
    primaryPurpose: i % 2 ? 'trade' : 'checking',
    hidden: true,
    topics: ['price-check', 'market'],
  }));
  await openLocalEditor(page, expected as typeof sites);
  const collection = page.getByRole('treeitem', { name: /^网站条目/ });
  if (isMobile) await collection.click();
  const purpose = page.getByLabel('整理主用途');
  await purpose.selectOption('checking');
  const saved = async () => JSON.parse(await localData(page, 'sites.json'));
  const reorder = page.getByRole('button', { name: 'Reorder Entries', exact: true });
  await reorder.click();
  const rows = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Move Up' }) });
  await expect(rows).toHaveCount(4);
  await rows.nth(1).getByRole('button', { name: 'Move Up' }).click();
  await page.getByRole('button', { name: 'Cancel Reordering Entries' }).click();
  expect(await saved()).toEqual(expected);
  await reorder.click();
  await rows.nth(1).getByRole('button', { name: 'Move Up' }).click();
  await page.getByRole('button', { name: 'Done Reordering Entries' }).click();
  [expected[0], expected[2]] = [expected[2], expected[0]];
  await expect.poll(saved).toEqual(expected);
  await purpose.selectOption('all');
  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await page.getByRole('menuitemradio', { name: '首页主用途', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /查价与过滤/ }).first()).toBeVisible();
  expect(await saved()).toEqual(expected);
  // Native selection works with both desktop and mobile collection lists.
  for (const site of [expected[0], expected[3]]) {
    await page.getByRole('row', { name: site.title, exact: true }).getByRole('checkbox').click();
  }
  await page.getByLabel('移至主用途').selectOption('guides');
  await page.getByRole('button', { name: '移组所选（2）' }).click();
  expected[0].primaryPurpose = expected[3].primaryPurpose = 'guides';
  await expect(page.getByText('已移组 2 项')).toBeVisible();
  await expect.poll(saved).toEqual(expected);
  await page.getByRole('row', { name: expected[1].title, exact: true }).click();
  const primary = page.getByRole('combobox', { name: '首页主用途' });
  await primary.click();
  await page.getByRole('option', { name: '资讯社区', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expected[1].primaryPurpose = 'news';
  await expect.poll(saved).toEqual(expected);
  await page.reload();
  // The OPFS picker fixture requires selecting the local repository again.
  await page.getByRole('button', { name: 'Work with Local Repository' }).click();
  if (isMobile) {
    await expect(collection.or(purpose)).toBeVisible();
    if (await collection.isVisible()) await collection.click();
  }
  await purpose.selectOption('guides');
  await reorder.click();
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText(expected[0].title);
  await expect(rows.last()).toContainText(expected[3].title);
  await page.screenshot({ path: testInfo.outputPath('cms-purpose-order.png') });
  expect(await saved()).toEqual(expected);
});
