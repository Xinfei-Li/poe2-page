import { expect, test, type Locator } from '@playwright/test';
import sites from '../src/data/sites.json' with { type: 'json' };
import { primaryPurposeFor, topicGroups } from '../src/scripts/purposes.ts';
import { localData, openLocalEditor } from './helpers/cms';

const regularGroups = topicGroups.filter((group) => group.key !== 'ban-risk');

async function expectPurposeFooter(section: Locator, total: number) {
  const divider = section.locator('.purpose-divider');
  await expect(section.locator('[data-expand-purpose]')).toHaveCount(total > 6 ? 1 : 0);
  await expect(divider).toHaveCount(total <= 6 ? 1 : 0);
  if (total > 6) return;
  await expect(divider).toHaveAttribute('aria-hidden', 'true');
  await expect(divider).toHaveText('');
  await expect(divider).toHaveCSS('pointer-events', 'none');
  await expect(divider).toHaveCSS('min-height', '44px');
  await expect(divider).toHaveCSS('margin-top', '10px');
  expect(
    await divider.evaluate((element) => {
      const line = element as HTMLElement;
      const grid = line.previousElementSibling!;
      const before = getComputedStyle(line, '::before');
      const after = getComputedStyle(line, '::after');
      const focused = document.activeElement;
      line.focus();
      return {
        decorative: !line.matches('button, a, [tabindex], [role]') && !line.children.length,
        unfocused: document.activeElement === focused && document.activeElement !== line,
        followsGrid: grid.classList.contains('website-grid'),
        fullWidth: line.getBoundingClientRect().width === grid.getBoundingClientRect().width,
        thin: before.height === '1px' && after.height === '1px',
        gradient: before.backgroundImage.includes('linear-gradient'),
        continuous: getComputedStyle(line).columnGap === 'normal',
      };
    }),
  ).toEqual({
    decorative: true,
    unfocused: true,
    followsGrid: true,
    fullWidth: true,
    thin: true,
    gradient: true,
    continuous: true,
  });
}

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
  await page.locator('#btn-more-filters').click();
  await page.locator('[data-sort="editor"]').click();
  for (const group of regularGroups) {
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
      await expectPurposeFooter(section, members.length);
    }
    if ([3, 4, 6].includes(members.length) || group.key === 'filters')
      await page.locator(`[data-purpose-group="${group.key}"]`).screenshot({
        path: testInfo.outputPath(`purpose-${group.key}-${members.length}.png`),
      });
  }
  for (const target of [staticPage, page]) {
    await expect(target.locator('[data-purpose-group="ban-risk"]')).toHaveCount(0);
  }
  await expect(page.locator('[data-purpose-group] h3[id]')).toHaveText(
    regularGroups.map((group) => group.label),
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
    primaryPurpose: i < 8 ? 'filters' : i < 15 ? 'trade' : 'character',
    topics: i < 8 ? ['filter-preset', 'build-ref'] : i < 15 ? ['market'] : ['build-ref'],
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
  const checking = page.locator('[data-purpose-group="filters"]');
  const trade = page.locator('[data-purpose-group="trade"]');
  const character = page.locator('[data-purpose-group="character"]');
  await expect(checking.locator('.website-card')).toHaveCount(6);
  await expect(trade.locator('.website-card')).toHaveCount(6);
  await expectPurposeFooter(trade, 6);
  await expect(page.locator('[data-purpose-group="guides"]')).toHaveCount(0);
  const checkingToggle = checking.locator('[data-expand-purpose]');
  await checkingToggle.focus();
  await page.keyboard.press('Enter');
  await expect(checking.locator('.website-card')).toHaveCount(7);
  await expect(checkingToggle).toBeFocused();
  await expect(checkingToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(character.locator('.website-card')).toHaveCount(6);
  await character.getByRole('button', { name: '展开其余 1 个' }).click();
  await checkingToggle.focus();
  await page.keyboard.press('Space');
  await expect(checking.locator('.website-card')).toHaveCount(6);
  await expect(checkingToggle).toBeFocused();
  await expect(checkingToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(character.locator('.website-card')).toHaveCount(7);
  const ids = await page
    .locator('.website-card')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-site-id')));
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).not.toContain('purpose-0');
  expect(ids).not.toContain('purpose-8');
  await page.locator('[data-group-filter="character"]').click();
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(14);
  await page.locator('[data-topic-filter="build-ref"]').click();
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(14);
  await page.getByRole('button', { name: '移除角色构筑', exact: true }).click();
  await page.locator('input[type="search"]').fill('Purpose Fixture');
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(20);
  await expect(page.locator('.purpose-divider, [data-expand-purpose]')).toHaveCount(0);
  await page.locator('input[type="search"]').fill('absent-site');
  await expect(page.locator('#directory-panel .website-card')).toHaveCount(0);
  await expect(page.locator('#filter-summary')).toContainText('0');
  await page.locator('#btn-reset-filters').click();
  await expectPurposeFooter(trade, 6);
  await expect(checking.locator('.website-card')).toHaveCount(6);
  await expect(character.locator('.website-card')).toHaveCount(7);
  await expect(page.locator('[data-purpose-group="guides"]')).toHaveCount(0);
});

test('generated groups with one through six public sites retain decorative dividers after filtering', async ({
  page,
}) => {
  const fixture = regularGroups.flatMap((group, index) =>
    Array.from({ length: index + 2 }, (_, i) => ({
      ...sites[0],
      id: `${group.key}-${i}`,
      title: `${group.label} Fixture ${i}`,
      homeGroup: undefined,
      section: 'websites',
      primaryPurpose: group.key,
      hidden: i === 0,
    })),
  );
  await page.route('/', async (route) => {
    const response = await route.fetch();
    const html = (await response.text()).replace(
      /(<script[^>]*id="poe2-catalog-data"[^>]*>)[\s\S]*?(<\/script>)/,
      (_, a, b) => a + JSON.stringify(fixture) + b,
    );
    await route.fulfill({ response, body: html });
  });
  await page.goto('/');
  for (const repaint of [false, true]) {
    if (repaint) {
      await page.locator('input[type="search"]').fill('Fixture');
      await expect(page.locator('#directory-panel .website-card')).toHaveCount(21);
      await expect(page.locator('.purpose-divider, [data-expand-purpose]')).toHaveCount(0);
      await page.locator('#btn-reset-filters').click();
    }
    for (const [index, group] of regularGroups.entries()) {
      const section = page.locator(`[data-purpose-group="${group.key}"]`);
      await expect(section.locator('.website-card')).toHaveCount(index + 1);
      await expectPurposeFooter(section, index + 1);
    }
  }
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
    primaryPurpose: i % 2 ? 'trade' : 'filters',
    hidden: true,
    topics: ['price-check', 'market'],
  }));
  await openLocalEditor(page, expected as typeof sites);
  const collection = page.getByRole('treeitem', { name: /^网站条目/ });
  if (isMobile) await collection.click();
  const purpose = page.getByLabel('整理主用途');
  await purpose.selectOption('filters');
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
  await expect(page.getByRole('button', { name: /过滤器/ }).first()).toBeVisible();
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
  // Wait for the save and return to the collection before reading OPFS or reloading.
  await expect(purpose).toBeVisible();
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
