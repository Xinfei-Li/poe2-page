import { randomUUID } from 'node:crypto';
import { test, expect } from './fixtures';
import { loginToAdmin } from './helpers/navigation';

test('recommendation handoff preserves a failed editor draft until the administrator explicitly discards it', async ({
  page,
}) => {
  const recommendation = {
    id: randomUUID(),
    title: '待审推荐网站',
    url: `https://example.com/draft-recommendation-${randomUUID()}`,
    description: '推荐简介',
    language: 'zh-Hans',
    status: 'pending',
    createdAt: Date.now(),
  };
  await page.route('**/market/api/navigation/submissions?*', async (route) => {
    await route.fulfill({ json: { submissions: [recommendation], hasMore: false } });
  });
  await page.route('**/market/api/navigation/sites', async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({
        status: 400,
        json: { error: '验收模拟：保存失败，请保留输入后重试。' },
      });
    } else await route.continue();
  });
  await loginToAdmin(page);
  await page.getByRole('button', { name: '新增公共卡片', exact: true }).click();
  const editor = page.getByRole('region', { name: '新增公共卡片', exact: true });
  const originalTitle = '尚未保存的编辑稿';
  const originalUrl = `https://example.com/unsaved-${randomUUID()}`;
  await editor.getByLabel('网站名称', { exact: true }).fill(originalTitle);
  await editor.getByLabel('网站网址', { exact: true }).fill(originalUrl);
  await editor.getByRole('textbox', { name: '简介', exact: true }).fill('应保留这段手动输入');
  await editor.getByRole('button', { name: '保存并发布', exact: true }).click();
  await expect(editor.getByRole('alert')).toContainText('保存失败');

  async function openRecommendation() {
    await page.getByRole('tab', { name: '用户推荐', exact: true }).click();
    const row = page
      .getByRole('article')
      .filter({ has: page.getByRole('heading', { name: recommendation.title, exact: true }) });
    await row.getByRole('button', { name: '加入公共目录', exact: true }).click();
  }
  await openRecommendation();
  const confirmation = page.getByRole('group', { name: '确认打开推荐编辑稿', exact: true });
  await expect(confirmation).toBeVisible();
  await expect(editor.getByLabel('网站名称', { exact: true })).toHaveValue(originalTitle);
  await expect(editor.getByLabel('网站网址', { exact: true })).toHaveValue(originalUrl);
  await confirmation.getByRole('button', { name: '保留当前编辑稿', exact: true }).click();
  await expect(confirmation).not.toBeVisible();
  await expect(editor.getByRole('textbox', { name: '简介', exact: true })).toHaveValue(
    '应保留这段手动输入',
  );
  await expect(editor.getByRole('alert')).toContainText('保存失败');

  await openRecommendation();
  await confirmation.getByRole('button', { name: '放弃并添加推荐', exact: true }).click();
  await expect(confirmation).not.toBeVisible();
  await expect(editor.getByLabel('网站名称', { exact: true })).toHaveValue(recommendation.title);
  await expect(editor.getByLabel('网站网址', { exact: true })).toHaveValue(recommendation.url);
  await expect(editor.getByRole('textbox', { name: '简介', exact: true })).toHaveValue(
    recommendation.description,
  );
  await expect(editor.getByRole('alert')).toHaveCount(0);
});

test('a public card with optional description and features omitted is never labelled as a private website', async ({
  page,
}) => {
  const site = {
    id: `site:${randomUUID()}`,
    title: '公共目录中的空简介网站',
    url: 'https://example.com/public-without-details',
    description: '',
    language: 'zh-Hans',
    category: '社区网站',
    mark: '公',
    section: 'websites',
    position: 0,
    hidden: false,
  };
  await page.route('**/market/api/navigation/catalog', async (route) => {
    await route.fulfill({ json: { sites: [site] } });
  });
  await page.goto('/');
  const card = page.locator(`[data-site-id="${site.id}"]`);
  await expect(card.getByRole('link', { name: site.title, exact: true })).toBeVisible();
  await expect(card).not.toContainText('我的个人网站');
  await page.getByRole('button', { name: '大卡片', exact: true }).click();
  await expect(card).toContainText('社区网站');
  await expect(card).not.toContainText('个人网站');
  await expect(
    card.getByRole('button', { name: `删除个人网站：${site.title}`, exact: true }),
  ).toHaveCount(0);
});
