import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures';

const storageKey = 'poe2.page.navigation.v1';
const submissionPath = '/market/api/navigation/submissions';
const personal = (id: string, url = `https://example.com/${id}`) => ({
  id: `custom:${id}`,
  title: `备份测试 ${id}`,
  url,
  description: '仅用于本地浏览器验收',
  language: 'zh-Hans',
});
const incoming = () => ({
  format: 'poe2.page.navigation',
  version: 1,
  exportedAt: '2026-10-07T12:00:00.000Z',
  preferences: {
    size: 'large',
    favorites: ['custom:duplicate', 'custom:existing', 'poe2db'],
    websites: [
      personal('duplicate', 'https://example.com/existing'),
      {
        ...personal('existing', 'https://example.com/new-from-backup'),
        title: '导入的新网站',
        serverScope: 'china',
        topics: ['tools'],
        submissionPending: true,
      },
    ],
  },
});

test('personal classification persists and only the original suggestion fields reach the inbox', async ({
  page,
}) => {
  let submitted: unknown;
  await page.route(`**${submissionPath}`, async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: '新增网站', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新增网站', exact: true });
  await dialog.getByLabel('网站名称', { exact: true }).fill('我的国服工具');
  await dialog
    .getByLabel('网站网址', { exact: true })
    .fill('https://example.com/personal-classification');
  await dialog.getByRole('combobox', { name: /^适用区服/ }).selectOption('china');
  await dialog.getByRole('checkbox', { name: '实用工具', exact: true }).check();
  await dialog.getByRole('button', { name: '添加网站', exact: true }).click();
  await expect(page.getByRole('status', { name: '导航操作提示' })).toContainText(
    '并提交给站长查看',
  );
  expect(submitted).toEqual({
    title: '我的国服工具',
    url: 'https://example.com/personal-classification',
    description: '',
    language: 'zh-Hans',
  });
  await page.reload();
  await page.getByRole('button', { name: '国服', exact: true }).click();
  const toggle = page.getByRole('button', { name: /^用途：/ });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('button', { name: '实用工具', exact: true }).click();
  const link = page.getByRole('link', { name: '我的国服工具', exact: true });
  await expect(link).toBeVisible();
  await page.getByRole('button', { name: '国际服', exact: true }).click();
  await expect(link).toHaveCount(0);
});

test('backup export downloads personal data, and import requires a reviewed merge without submitting imported sites', async ({
  page,
}) => {
  await page.addInitScript(
    ({ key, site }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            size: 'small',
            favorites: [site.id],
            websites: [site],
          }),
        );
    },
    { key: storageKey, site: personal('existing') },
  );
  let submissions = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === submissionPath && request.method() === 'POST')
      submissions++;
  });
  await page.goto('/');
  await expect(page.locator('[data-site-id="poe2db"]')).toBeVisible();
  await page.getByRole('button', { name: '我的导航备份', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '我的导航备份', exact: true });
  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '导出我的导航', exact: true }).click();
  const download = await downloaded;
  const exported = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(exported.format).toBe('poe2.page.navigation');
  expect(exported.preferences.websites).toHaveLength(1);
  expect(exported.preferences.websites[0].id).toBe('custom:existing');
  expect(exported.preferences.websites[0].submissionPending).toBeUndefined();
  expect(exported.preferences.catalog).toBeUndefined();
  const before = await page.evaluate((key) => localStorage.getItem(key), storageKey);
  await dialog.getByLabel(/^选择导航备份/).setInputFiles({
    name: 'my-navigation.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(incoming())),
  });
  const preview = dialog.getByRole('region', { name: '导航导入预览', exact: true });
  await expect(preview).toContainText('新增个人网站');
  await expect(preview.locator('dd')).toHaveText(['1', '1', '2']);
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe(before);
  await preview.getByRole('button', { name: '确认合并导入', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('合并完成');
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey);
  expect(stored.size).toBe('small');
  expect(stored.websites).toHaveLength(2);
  expect(stored.websites[0].title).toBe('备份测试 existing');
  expect(stored.websites[1].id).not.toBe('custom:existing');
  expect(stored.websites[1].submissionPending).toBe(false);
  expect(stored.websites[1].serverScope).toBe('china');
  expect(stored.favorites).toContain(stored.websites[1].id);
  expect(stored.favorites).toContain('poe2db');
  await dialog.getByRole('button', { name: '关闭弹窗', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('link', { name: '导入的新网站', exact: true })).toBeVisible();
  expect(submissions).toBe(0);
});

test('invalid imports and unavailable browser storage leave existing navigation unchanged', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '设为最爱：官方交易', exact: true }).click();
  const before = await page.evaluate((key) => localStorage.getItem(key), storageKey);
  await page.getByRole('button', { name: '我的导航备份', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '我的导航备份', exact: true });
  const unsafe = incoming();
  unsafe.preferences.websites[0].url = 'javascript:alert(1)';
  await dialog.getByLabel(/^选择导航备份/).setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(unsafe)),
  });
  await expect(dialog.getByRole('alert')).toContainText('无效或非公开');
  await expect(dialog.getByRole('button', { name: '确认合并导入', exact: true })).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe(before);
  await dialog.getByLabel(/^选择导航备份/).setInputFiles({
    name: 'valid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(incoming())),
  });
  await expect(dialog.getByRole('region', { name: '导航导入预览', exact: true })).toBeVisible();
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name: string, value: string) {
      if (name === key) throw new DOMException('Storage full', 'QuotaExceededError');
      return original.call(this, name, value);
    };
  }, storageKey);
  await dialog.getByRole('button', { name: '确认合并导入', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('浏览器无法保存');
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe(before);
  await expect(dialog.getByRole('button', { name: '确认合并导入', exact: true })).toBeVisible();
});
