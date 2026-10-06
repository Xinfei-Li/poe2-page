import { readFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

const searchQuery = {
  query: {
    status: { option: 'online' },
    stats: [
      {
        type: 'and',
        filters: [
          { id: 'explicit.stat_3299347043', value: { min: 75, max: 120 } },
          { id: 'explicit.stat_1050105434', value: { min: 30 }, disabled: true },
        ],
      },
    ],
    filters: {
      type_filters: { filters: { category: { option: 'accessory.ring' }, ilvl: { min: 60 } } },
      trade_filters: { filters: { price: { min: 2, max: 8, option: 'divine' } } },
    },
  },
  sort: { price: 'asc' },
};

async function login(page: Page) {
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!password) throw new Error('The isolated E2E server must supply E2E_ADMIN_PASSWORD.');
  await page.goto('/market/login');
  await page.getByLabel('管理密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible();
}

async function save(page: Page, scope: 'local' | 'public') {
  await page
    .getByRole('button', { name: scope === 'local' ? '保存到本地' : '保存公共档案', exact: true })
    .first()
    .click();
  await expect(page.locator('.save-status')).toContainText('已保存');
  await expect(page).toHaveURL(new RegExp(`/market/editor\\?scope=${scope}&id=.+`));
}

async function assertImportedFilters(page: Page) {
  await expect(page.getByRole('combobox', { name: 'Item Category', exact: true })).toHaveText(
    'Ring',
  );
  await expect(page.getByRole('combobox', { name: 'Seller Status', exact: true })).toHaveText(
    'In Person (Online)',
  );
  await expect(
    page.getByRole('combobox', { name: 'Buyout Price Currency', exact: true }),
  ).toHaveText('Divine Orb');
  await expect(page.getByRole('combobox', { name: '词条（输入并选择官方词条）' })).toHaveCount(2);
  await expect(
    page.getByRole('combobox', { name: '词条（输入并选择官方词条）' }).nth(0),
  ).toHaveValue('# to maximum Life');
  await expect(
    page.getByRole('combobox', { name: '词条（输入并选择官方词条）' }).nth(1),
  ).toHaveValue('# to maximum Mana');
  await expect(page.getByRole('textbox', { name: '词条最小值', exact: true }).nth(0)).toHaveValue(
    '75',
  );
  await expect(page.getByRole('textbox', { name: '词条最大值', exact: true }).nth(0)).toHaveValue(
    '120',
  );
  await expect(page.getByRole('textbox', { name: '词条最小值', exact: true }).nth(1)).toHaveValue(
    '30',
  );
  await expect(
    page.getByRole('checkbox', { name: '启用 # to maximum Life', exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole('checkbox', { name: '启用 # to maximum Mana', exact: true }),
  ).not.toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Item Level min', exact: true })).toHaveValue(
    '60',
  );
  await expect(page.getByRole('textbox', { name: 'Buyout Price min', exact: true })).toHaveValue(
    '2',
  );
  await expect(page.getByRole('textbox', { name: 'Buyout Price max', exact: true })).toHaveValue(
    '8',
  );
}

test('local market archive survives reopening and a JSON backup round trip', async ({
  page,
}, testInfo) => {
  const title = `E2E 本地市集 ${testInfo.project.name}`;
  await page.goto('/market/?scope=local');
  await page.getByRole('link', { name: '新建本地档案' }).click();
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toBeEditable();
  await page.getByRole('textbox', { name: '档案名称', exact: true }).fill(title);
  await page.getByRole('textbox', { name: '赛季', exact: true }).fill('Forbidden Rites');
  await page
    .getByRole('textbox', { name: '档案备注', exact: true })
    .fill('仅用于隔离环境的自动验收');
  await page.getByRole('textbox', { name: 'Item Level min', exact: true }).fill('65');
  await save(page, 'local');
  const originalId = new URL(page.url()).searchParams.get('id');

  await page.getByRole('button', { name: '← 档案目录', exact: true }).click();
  await page.getByRole('tab', { name: /我的本地档案/ }).click();
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await expect(card).toContainText('Forbidden Rites');
  await card.getByRole('link', { name: new RegExp('^' + title) }).click();
  await page.getByRole('button', { name: '编辑条件', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toHaveValue(title);
  await expect(page.getByRole('textbox', { name: 'Item Level min', exact: true })).toHaveValue(
    '65',
  );
  await expect(page.getByRole('textbox', { name: '档案备注', exact: true })).toHaveValue(
    '仅用于隔离环境的自动验收',
  );

  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出备份', exact: true }).click();
  const download = await downloaded;
  const backupFile = testInfo.outputPath('market-backup.json');
  await download.saveAs(backupFile);
  const backup = JSON.parse(await readFile(backupFile, 'utf8'));
  expect(backup).toMatchObject({ format: 'poe2-trade-archive', version: 1 });
  expect(backup.archives).toHaveLength(1);
  expect(backup.archives[0]).toMatchObject({ id: originalId, title, league: 'Forbidden Rites' });
  expect(
    backup.archives[0].sections.flatMap(
      (section: { rows: { text: string; min: string }[] }) => section.rows,
    ),
  ).toContainEqual(expect.objectContaining({ text: 'Item Level', min: '65' }));

  await page.locator('input[type="file"]').setInputFiles(backupFile);
  await expect(page.getByText('备份已导入本地，没有上传公共档案。', { exact: true })).toBeVisible();
  const importedId = new URL(page.url()).searchParams.get('id');
  expect(importedId).toBeTruthy();
  expect(importedId).not.toBe(originalId);
  await page.reload();
  await page.getByRole('button', { name: '编辑条件', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toHaveValue(title);
  await expect(page.getByRole('textbox', { name: 'Item Level min', exact: true })).toHaveValue(
    '65',
  );
  await page.getByRole('button', { name: '← 档案目录', exact: true }).click();
  await expect(page.getByRole('tab', { name: '我的本地档案 (2)', exact: true })).toBeVisible();
});

for (const inputType of ['search JSON', 'official full link'] as const) {
  test(`market imports ${inputType} and preserves filters after save/reload`, async ({ page }) => {
    await page.goto('/market/editor?scope=local&new=1');
    await expect(page.getByRole('button', { name: '导入市集链接', exact: true })).toBeEnabled();
    await page.getByRole('textbox', { name: '档案名称', exact: true }).fill('E2E 筛选条件');
    await page.getByRole('button', { name: '导入市集链接', exact: true }).click();
    const json = JSON.stringify(searchQuery);
    const input =
      inputType === 'search JSON'
        ? json
        : `https://www.pathofexile.com/trade2/search/poe2/Forbidden%20Rites/${gzipSync(json).toString('base64url')}`;
    await page.getByRole('textbox', { name: '市集链接 / JSON' }).fill(input);
    await page.getByRole('button', { name: '导入当前档案', exact: true }).click();
    const guard = page.getByRole('alertdialog', { name: '放弃未保存的修改？' });
    await expect(guard).toBeVisible();
    await guard.getByRole('button', { name: '继续', exact: true }).click();
    await assertImportedFilters(page);
    if (inputType === 'official full link') {
      await expect(page.getByRole('textbox', { name: '赛季', exact: true })).toHaveValue(
        'Forbidden Rites',
      );
    }
    await page.getByRole('textbox', { name: '赛季', exact: true }).fill('Forbidden Rites');
    await save(page, 'local');
    await page.reload();
    await page.getByRole('button', { name: '编辑条件', exact: true }).click();
    await assertImportedFilters(page);
    await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toHaveValue(
      'E2E 筛选条件',
    );
    await expect(page.getByRole('textbox', { name: '原始市集链接', exact: true })).toHaveValue(
      /^https:\/\/www\.pathofexile\.com\/trade2\/search\/poe2\/Forbidden%20Rites\/H4sI/,
    );
    const generatedLink = await page
      .getByRole('textbox', { name: '原始市集链接', exact: true })
      .inputValue();
    const encodedQuery = new URL(generatedLink).pathname.split('/').at(-1)!;
    const generatedQuery = JSON.parse(
      gunzipSync(Buffer.from(encodedQuery, 'base64url')).toString('utf8'),
    );
    expect(generatedQuery.status).toEqual({ option: 'online' });
    expect(generatedQuery.filters.type_filters.filters.category).toEqual({
      option: 'accessory.ring',
    });
    expect(generatedQuery.filters.trade_filters.filters.price).toEqual({
      min: 2,
      max: 8,
      option: 'divine',
    });
  });
}

test('admin creates, edits and deletes a public archive; visitors see a read-only copy', async ({
  page,
}, testInfo) => {
  const title = `E2E 公共市集 ${testInfo.project.name} ${Date.now()}`;
  const updatedTitle = `${title} 已编辑`;
  await login(page);
  await page.getByRole('link', { name: '新建公共档案', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toBeEditable();
  await page.getByRole('textbox', { name: '档案名称', exact: true }).fill(title);
  await page.getByRole('textbox', { name: '赛季', exact: true }).fill('Forbidden Rites');
  await save(page, 'public');
  const archiveUrl = page.url();
  const id = new URL(archiveUrl).searchParams.get('id');

  await page.reload();
  await page.getByRole('button', { name: '编辑条件', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toHaveValue(title);
  await page.getByRole('textbox', { name: '档案名称', exact: true }).fill(updatedTitle);
  await page.getByRole('textbox', { name: '档案备注', exact: true }).fill('公共编辑已持久化');
  await save(page, 'public');
  await page.getByRole('button', { name: '← 档案目录', exact: true }).click();
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page).toHaveURL(/\/market\/$/);
  await expect(page.getByRole('heading', { name: '市集档案目录', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '退出登录', exact: true })).toHaveCount(0);
  await expect(page.locator('a[href^="/market/login"]')).toHaveCount(0);
  const visitor = await page.request.get('/market/api/archives');
  expect((await visitor.json()).isAdmin).toBe(false);
  await page.goto(archiveUrl);
  await expect(
    page.getByRole('button', { name: `复制 ${updatedTitle}`, exact: true }),
  ).toBeVisible();
  await expect(page.getByText('公共编辑已持久化', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑条件', exact: true })).toBeDisabled();
  await expect(
    page.getByRole('button', { name: '公共档案只读', exact: true }).first(),
  ).toBeDisabled();

  const denied = await page.request.patch('/market/api/archives', {
    headers: { Origin: new URL(page.url()).origin },
    data: { id, title: 'visitor must not overwrite' },
  });
  expect(denied.status()).toBe(403);
  expect(await denied.json()).toMatchObject({
    error: '只有站长可以修改公共档案，请保存本地副本。',
  });
  await page.reload();
  await expect(
    page.getByRole('button', { name: `复制 ${updatedTitle}`, exact: true }),
  ).toBeVisible();

  await login(page);
  await page.getByRole('searchbox', { name: '搜索档案', exact: true }).fill(updatedTitle);
  await page.getByRole('button', { name: '管理档案', exact: true }).click();
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: updatedTitle, exact: true }) });
  await expect(card).toBeVisible();
  const confirmation = page.waitForEvent('dialog');
  const deleting = card.getByRole('button', { name: '删除', exact: true }).click();
  const dialog = await confirmation;
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toContain(updatedTitle);
  await dialog.accept();
  await deleting;
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: updatedTitle, exact: true })).toHaveCount(0);
  const remaining = await page.request.get('/market/api/archives');
  expect(remaining.ok()).toBeTruthy();
  expect((await remaining.json()).archives).not.toContainEqual(expect.objectContaining({ id }));
});

test('unauthenticated public writes are denied for both directories', async ({ page }) => {
  await page.goto('/market/');
  await expect(page.getByRole('heading', { name: '市集档案目录', exact: true })).toBeVisible();
  await expect(page.locator('a[href^="/market/login"]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '新建公共档案', exact: true })).toHaveCount(0);
  const origin = new URL(page.url()).origin;
  for (const endpoint of ['/market/api/archives', '/market/api/atlas-archives']) {
    const before = await page.request.get(endpoint);
    expect(before.ok()).toBeTruthy();
    const snapshot = await before.json();
    expect(snapshot.isAdmin).toBe(false);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await page.request.fetch(endpoint, {
        method,
        headers: { Origin: origin },
        data: { id: 'e2e-unauthorized', title: 'must not be stored' },
      });
      expect(response.status(), `${method} ${endpoint}`).toBe(403);
    }
    const after = await page.request.get(endpoint);
    expect(after.ok()).toBeTruthy();
    expect((await after.json()).archives).toEqual(snapshot.archives);
  }
});

test('public tool pages expose no administrator entry and retain local editing', async ({
  page,
}) => {
  for (const [path, heading] of [
    ['/market/', '市集档案目录'],
    ['/atlas/', '异界天赋档案目录'],
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(
      page.locator(
        'a[href^="/market/login"], a[href^="/market/navigation-admin"], a[href="/admin"]',
      ),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: '退出登录', exact: true })).toHaveCount(0);
    await page.getByRole('tab', { name: /我的本地档案/ }).click();
    await expect(page.getByRole('link', { name: '新建本地档案', exact: true })).toBeVisible();
  }
  await page.goto('/market/editor?scope=local&new=1');
  await expect(page.getByRole('textbox', { name: '档案名称', exact: true })).toBeEditable();
  await expect(
    page.locator('a[href^="/market/login"], a[href^="/market/navigation-admin"], a[href="/admin"]'),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: '保存到本地', exact: true }).first()).toBeEnabled();
});
