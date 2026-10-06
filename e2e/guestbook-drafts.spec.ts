import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { loginToAdmin } from './helpers/navigation';

const endpoint = '/market/api/guestbook';

async function openGuestbookManagement(page: Page) {
  await page.getByRole('tab', { name: '留言管理', exact: true }).click();
  const panel = page.getByRole('tabpanel', { name: '留言管理', exact: true });
  await expect(panel.getByRole('region', { name: '留言管理列表', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  return panel;
}

test('reply drafts survive filtering, publication, concurrent edits and failed saves', async ({
  page,
  context,
}, testInfo) => {
  const suffix = randomUUID().slice(0, 8);
  const name = `草稿 ${testInfo.project.name} ${suffix}`;
  const localReply = `尚未保存的站长回复 ${suffix}`;
  const remoteReply = `另一窗口保存的回复 ${suffix}`;
  const retryReply = `保存失败后重试的回复 ${suffix}`;

  // Use one public submission per project; all later writes modify this same record.
  await page.goto('/');
  const form = page.getByRole('form', { name: '发表留言', exact: true });
  await form.getByLabel('称呼（选填）', { exact: true }).fill(name);
  await form.getByLabel('留言内容', { exact: true }).fill(`草稿保留验收 ${suffix}`);
  await form.getByRole('button', { name: '提交留言', exact: true }).click();
  await expect(form.getByRole('status')).toHaveText('留言已提交，待站长审核后公开。');

  await loginToAdmin(page);
  const panel = await openGuestbookManagement(page);
  const filter = panel.getByRole('combobox', { name: '筛选留言状态', exact: true });
  const record = panel.getByRole('article', { name, exact: true });
  const replyInput = record.getByLabel('站长回复', { exact: true });
  await replyInput.fill(localReply);
  await expect(record).toContainText('此留言有未保存回复');

  await filter.selectOption('published');
  await expect(record).toHaveCount(0);
  await filter.selectOption('pending');
  await expect(replyInput).toHaveValue(localReply);

  await record.getByRole('button', { name: '公开留言', exact: true }).click();
  await expect(record).toHaveCount(0);
  await filter.selectOption('published');
  await expect(replyInput).toHaveValue(localReply);
  const publishedReply = await page.evaluate(
    async ({ path, name }) => {
      const response = await fetch(path);
      const result = await response.json();
      return result.messages.find((message: { name: string }) => message.name === name)?.reply;
    },
    { path: endpoint, name },
  );
  expect(publishedReply).toBe('');

  const otherWindow = await context.newPage();
  try {
    await otherWindow.goto('/admin');
    const otherPanel = await openGuestbookManagement(otherWindow);
    await otherPanel
      .getByRole('combobox', { name: '筛选留言状态', exact: true })
      .selectOption('published');
    const otherRecord = otherPanel.getByRole('article', { name, exact: true });
    await otherRecord.getByLabel('站长回复', { exact: true }).fill(remoteReply);
    await otherRecord.getByRole('button', { name: '保存回复', exact: true }).click();
    await expect(otherPanel.getByRole('status')).toHaveText('站长回复已保存。');
  } finally {
    await otherWindow.close();
  }

  await panel.getByRole('button', { name: '刷新留言', exact: true }).click();
  await expect(panel.getByRole('region', { name: '留言管理列表', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(replyInput).toHaveValue(localReply);
  await expect(record).toContainText('这条留言的回复已更新，你未保存的内容已保留。');
  await record.getByRole('button', { name: '保存回复', exact: true }).click();
  await expect(panel.getByRole('status')).toHaveText('站长回复已保存。');
  await expect(record.locator('.guestbook-draft-notice')).toHaveCount(0);
  await panel.getByRole('button', { name: '刷新留言', exact: true }).click();
  await expect(panel.getByRole('region', { name: '留言管理列表', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(replyInput).toHaveValue(localReply);

  await replyInput.fill(retryReply);
  await page.route(`**${endpoint}/admin/*`, async (route) => {
    if (route.request().method() === 'PATCH') await route.abort('failed');
    else await route.continue();
  });
  await record.getByRole('button', { name: '保存回复', exact: true }).click();
  await expect(panel.getByRole('alert')).toContainText('内容已保留');
  await expect(replyInput).toHaveValue(retryReply);
  await page.unroute(`**${endpoint}/admin/*`);
  await record.getByRole('button', { name: '保存回复', exact: true }).click();
  await expect(panel.getByRole('status')).toHaveText('站长回复已保存。');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await panel.getByRole('button', { name: '刷新留言', exact: true }).click();
  await expect(panel.getByRole('region', { name: '留言管理列表', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await expect(replyInput).toHaveValue(retryReply);
  await expect(record.getByRole('button', { name: '保存回复', exact: true })).toBeDisabled();

  await record.getByRole('button', { name: '删除留言', exact: true }).click();
  await record
    .getByRole('group', { name: '确认删除留言', exact: true })
    .getByRole('button', { name: '确认删除', exact: true })
    .click();
  await expect(record).toHaveCount(0);
});
