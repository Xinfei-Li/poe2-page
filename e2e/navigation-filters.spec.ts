import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';
import { loginToAdmin, withIndependentVisitor } from './helpers/navigation';

test('realm, purpose and search combine without changing favorites or the glass presentation', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const filter = page.getByRole('region', { name: '筛选网站', exact: true });
  const card = (id: string) => page.locator(`.website-card[data-site-id="${id}"]`);
  await expect(card('usagi-deals').locator('.website-author')).toContainText('个人站');
  await expect(card('poecurrency-cn')).toBeVisible();
  await expect(card('hideoutshowcase-poe2').getByRole('link')).toHaveAttribute(
    'href',
    /game_version=2/,
  );
  await expect(card('tool-regex')).toHaveCount(0);
  const channel = page.getByRole('link', { name: '站长的 B 站', exact: true });
  await expect(channel).toHaveAttribute('href', 'https://space.bilibili.com/143541859');
  await expect(channel).toHaveAttribute('rel', /noopener/);
  for (const id of ['usagi-deals', 'poe2-codex', 'poecurrency-cn']) {
    await expect(card(id).locator('.website-mark svg')).toBeVisible();
    await expect(card(id).locator('.language-badge')).toHaveCSS('font-weight', '400');
  }
  const colors = await page
    .locator('.website-card h3')
    .evaluateAll((headings) => headings.map((heading) => getComputedStyle(heading).color));
  expect(new Set(colors).size).toBeGreaterThanOrEqual(6);
  await page.getByRole('button', { name: '设为最爱：官方交易', exact: true }).click();
  await filter.getByRole('button', { name: '国服', exact: true }).click();
  await expect(card('poecurrency-cn')).toBeVisible();
  await expect(card('poe2-codex')).toBeVisible();
  await expect(card('poe2-trade')).toHaveCount(0);
  await expect(card('usagi-deals')).toHaveCount(0);
  const disclosure = filter.getByRole('button', { name: /^用途：/ });
  if (await disclosure.isVisible()) await disclosure.click();
  await filter.getByRole('button', { name: '物品过滤', exact: true }).click();
  await expect(card('yile-filter')).toBeVisible();
  await expect(card('poecurrency-cn')).toHaveCount(0);
  await page.getByRole('searchbox', { name: '搜索网站', exact: true }).fill('一乐 国服');
  await expect(page.locator('.website-card')).toHaveCount(1);
  await expect(filter.getByRole('status')).toContainText('找到 1 个网站');
  await page.screenshot({
    path: testInfo.outputPath('navigation-filtered.png'),
    animations: 'disabled',
  });
  await filter.getByRole('button', { name: '清除筛选', exact: true }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await expect(
    page
      .getByRole('region', { name: '最爱的网站', exact: true })
      .getByRole('link', { name: '官方交易', exact: true }),
  ).toBeVisible();
  await expect(card('poecurrency-cn')).toBeVisible();
  await page.reload();
  await expect(
    card('poe2-trade').getByRole('button', { name: '取消最爱：官方交易', exact: true }),
  ).toBeVisible();
  await filter.getByRole('button', { name: '国际服', exact: true }).click();
  await expect(card('usagi-deals')).toBeVisible();
  await expect(card('poecurrency-cn')).toHaveCount(0);
  await filter.getByRole('button', { name: '清除筛选', exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath('navigation-directory.png'),
    animations: 'disabled',
  });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
});

test('admin taxonomy changes persist, export and drive the public filters', async ({
  page,
  browser,
  baseURL,
}) => {
  const title = `分类验收 ${randomUUID().slice(0, 8)}`;
  await loginToAdmin(page);
  await page.getByRole('button', { name: '新增公共卡片', exact: true }).click();
  const editor = page.getByRole('region', { name: '新增公共卡片', exact: true });
  await editor.getByLabel('网站名称', { exact: true }).fill(title);
  await editor.getByLabel('网站网址', { exact: true }).fill(`https://example.com/${randomUUID()}`);
  await editor.getByRole('textbox', { name: '简介', exact: true }).fill('本地分类编辑验收');
  await editor.getByRole('combobox', { name: '适用区服', exact: true }).selectOption('china');
  await editor.getByRole('checkbox', { name: '物品过滤', exact: true }).check();
  await editor.getByRole('checkbox', { name: '实用工具', exact: true }).check();
  await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
  const record = page
    .getByRole('region', { name: '公共网站卡片列表', exact: true })
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(record).toContainText('国服');
  await page.reload();
  await record.getByRole('button', { name: '编辑', exact: true }).click();
  const edit = page.getByRole('region', { name: '编辑公共卡片', exact: true });
  await expect(edit.getByRole('combobox', { name: '适用区服', exact: true })).toHaveValue('china');
  await expect(edit.getByRole('checkbox', { name: '物品过滤', exact: true })).toBeChecked();
  await edit.getByRole('combobox', { name: '适用区服', exact: true }).selectOption('global');
  await edit.getByRole('checkbox', { name: '实用工具', exact: true }).uncheck();
  await edit.getByRole('button', { name: '保存并发布', exact: true }).click();
  await expect(record).toContainText('国际服');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出目录备份', exact: true }).click();
  const backup = JSON.parse(await readFile((await (await downloading).path())!, 'utf8'));
  const saved = backup.sites.find((site: { title: string }) => site.title === title);
  expect(saved.serverScope).toBe('global');
  expect(saved.topics).toEqual(['filters']);
  await withIndependentVisitor(browser, baseURL, async (visitor) => {
    const filters = visitor.getByRole('region', { name: '筛选网站', exact: true });
    await expect(visitor.getByRole('link', { name: title, exact: true })).toBeVisible();
    await filters.getByRole('button', { name: '国服', exact: true }).click();
    await expect(visitor.getByRole('link', { name: title, exact: true })).toHaveCount(0);
    await filters.getByRole('button', { name: '国际服', exact: true }).click();
    const disclosure = filters.getByRole('button', { name: /^用途：/ });
    if (await disclosure.isVisible()) await disclosure.click();
    await filters.getByRole('button', { name: '物品过滤', exact: true }).click();
    await expect(visitor.getByRole('link', { name: title, exact: true })).toBeVisible();
  });
  await record.getByRole('button', { name: '删除卡片', exact: true }).click();
  await record
    .getByRole('group', { name: '确认删除公共卡片', exact: true })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(record).toHaveCount(0);
});
