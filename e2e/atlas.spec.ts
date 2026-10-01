import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

async function chooseRitualBranch(page: Page) {
  await page.getByRole('textbox', { name: '搜索天赋名称或分支效果' }).fill('活力献祭');
  await page.getByRole('button', { name: '定位 活力献祭', exact: true }).click();
  await page.getByRole('button', { name: '活力献祭', exact: true }).click();
  const choice = page.getByRole('dialog', { name: '活力献祭', exact: true });
  await expect(choice).toBeVisible();
  await choice.getByRole('button', { name: '☆ 标记为关键大天赋', exact: true }).click();
  await choice.getByRole('button', { name: /^第 2 项：/ }).click();
  await expect(choice).not.toBeVisible();
  await expect(page.locator('#count')).toHaveText('1');
  await expect(page.locator('#key-count')).toHaveText('1');
  await expect(page.locator('#selection')).toContainText('第 2 / 3 项');
  await expect(
    page.getByRole('button', { name: '活力献祭，已选第 2 项，关键大天赋', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
}

async function assertSavedBranch(page: Page) {
  await expect(page.locator('#count')).toHaveText('1');
  await expect(page.locator('#key-count')).toHaveText('1');
  await expect(page.locator('#selection')).toContainText('活力献祭');
  await expect(page.locator('#selection')).toContainText('第 2 / 3 项');
  await expect(
    page.getByRole('button', { name: '活力献祭，已选第 2 项，关键大天赋', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
}

test('atlas selection, branch and key marker survive save, directory reopening and reload', async ({
  page,
}, testInfo) => {
  const title = `E2E 天赋方案 ${testInfo.project.name}`;
  await page.goto('/atlas/?scope=local');
  await page.getByRole('link', { name: '新建本地档案', exact: true }).click();
  await expect(page.getByRole('button', { name: '保存本地档案', exact: true })).toBeEnabled();
  await page.getByRole('textbox', { name: '档案名称', exact: true }).fill(title);
  await page.getByRole('textbox', { name: '赛季', exact: true }).fill('E2E 隔离赛季');
  await chooseRitualBranch(page);
  await page.getByRole('button', { name: '保存本地档案', exact: true }).click();
  await expect(page.locator('#archive-status')).toHaveText(
    '本地档案已保存，可从档案目录重新打开。',
  );
  await expect(page).toHaveURL(/\/atlas\/editor\/\?scope=local&id=.+/);
  const savedUrl = page.url();

  await page.getByRole('link', { name: '← 档案目录', exact: true }).click();
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(card).toContainText('E2E 隔离赛季');
  await card.getByRole('link', { name: new RegExp(title) }).click();
  await expect(page).toHaveURL(savedUrl);
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toHaveValue(title);
  await assertSavedBranch(page);
  await page.reload();
  await expect(page.getByRole('button', { name: '保存本地档案', exact: true })).toBeEnabled();
  await assertSavedBranch(page);
});

test('atlas JSON export preserves branch metadata and imports it after clearing selection', async ({
  page,
}, testInfo) => {
  await page.goto('/atlas/editor/?scope=local&new=1');
  await expect(page.getByRole('button', { name: '保存本地档案', exact: true })).toBeEnabled();
  await chooseRitualBranch(page);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出方案', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('poe2-atlas-branches.json');
  const backupFile = testInfo.outputPath('atlas-plan.json');
  await download.saveAs(backupFile);
  const exported = JSON.parse(await readFile(backupFile, 'utf8'));
  expect(exported).toMatchObject({
    format: 'poe2-atlas-branches',
    version: 2,
    selected: ['20223'],
    choices: { '20223': 2 },
    keyNodes: ['20223'],
  });
  expect(exported.dataVersion).toEqual(expect.any(String));

  await page.getByRole('button', { name: '清空选择', exact: true }).click();
  await expect(page.locator('#count')).toHaveText('0');
  await expect(page.locator('#key-count')).toHaveText('0');
  await page.locator('#file').setInputFiles(backupFile);
  await expect(page.locator('#status')).toHaveText('分支方案已导入。');
  await assertSavedBranch(page);
  await page.getByRole('textbox', { name: '档案名称', exact: true }).fill('E2E 导入后的天赋方案');
  await page.getByRole('button', { name: '保存本地档案', exact: true }).click();
  await expect(page.locator('#archive-status')).toHaveText(
    '本地档案已保存，可从档案目录重新打开。',
  );
  await page.reload();
  await expect(page.getByRole('button', { name: '保存本地档案', exact: true })).toBeEnabled();
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toHaveValue(
    'E2E 导入后的天赋方案',
  );
  await assertSavedBranch(page);
});
