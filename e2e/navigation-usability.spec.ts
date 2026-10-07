import { test, expect } from './fixtures';

test('fresh mobile visitors see a complete first card and can expand purpose filters', async ({
  page,
  isMobile,
}, testInfo) => {
  await page.goto('/');
  await expect(page.locator('.website-card').first()).toBeVisible();
  await testInfo.attach('first-card-layout', {
    body: JSON.stringify({
      viewport: page.viewportSize(),
      firstCard: await page.locator('.website-card').first().boundingBox(),
    }),
    contentType: 'application/json',
  });
  const toggle = page.getByRole('button', { name: /^用途：/ });
  if (isMobile) {
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: '剧情攻略', exact: true })).toBeHidden();
    const firstCard = await page.locator('.website-card').first().boundingBox();
    expect(firstCard!.y + firstCard!.height).toBeLessThan(page.viewportSize()!.height);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  }
  await page.getByRole('button', { name: '藏身处', exact: true }).click();
  await expect(page.locator('.website-card')).toHaveCount(1);
  if (isMobile) {
    await toggle.click();
    await expect(toggle).toContainText('藏身处');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  }
  await page.getByRole('button', { name: '清除筛选', exact: true }).click();
  await expect(page.locator('.empty-favorites-hint')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: testInfo.outputPath('home-preview.png'),
    animations: 'disabled',
    scale: 'css',
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('narrow screens and the filter breakpoint keep controls within the viewport', async ({
  page,
}) => {
  await page.goto('/');
  for (const width of [320, 600, 601]) {
    await page.setViewportSize({ width, height: 900 });
    const toggle = page.getByRole('button', { name: /^用途：/ });
    const topic = page.getByRole('button', { name: '剧情攻略', exact: true });
    if (width <= 600) {
      await expect(toggle).toBeVisible();
      await expect(topic).toBeHidden();
      await toggle.click();
      await expect(topic).toBeVisible();
      await toggle.click();
    } else {
      await expect(toggle).toBeHidden();
      await expect(topic).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

test('medium cards retain usage requirements while small and large have distinct information levels', async ({
  page,
}) => {
  await page.goto('/');
  const exchange = page.locator('[data-site-id="exiled-exchange-2"]');
  await expect(exchange.getByLabel('使用提示')).toContainText('国际服');
  await expect(exchange.getByLabel('使用提示')).toContainText('需安装桌面程序');
  await expect(
    page.locator('[data-site-id="craft-of-exile"]').getByLabel('使用提示'),
  ).toContainText('测试版，核对游戏版本');
  await expect(exchange.locator('.website-features')).toHaveCount(0);
  await page.getByRole('button', { name: '小卡片', exact: true }).click();
  await expect(exchange.locator('.website-description, .website-taxonomy')).toHaveCount(0);
  await page.getByRole('button', { name: '大卡片', exact: true }).click();
  await expect(exchange.getByLabel('网站分类')).toContainText('交易物价');
  await expect(exchange.getByLabel('网站功能')).toContainText('国服支持未确认');
  await page.getByRole('button', { name: '中卡片', exact: true }).click();
  await expect(exchange.getByLabel('使用提示')).toContainText('需安装桌面程序');
});

test('legacy personal favorites remain visible with an explicit unclassified notice', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'poe2.page.navigation.v1',
      JSON.stringify({
        version: 1,
        size: 'medium',
        favorites: ['custom:legacy'],
        websites: [
          {
            id: 'custom:legacy',
            title: '旧收藏示例',
            url: 'https://example.com/legacy',
            description: '旧版浏览器收藏',
            language: 'zh-Hans',
            custom: true,
          },
        ],
      }),
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: '国服', exact: true }).click();
  const toggle = page.getByRole('button', { name: /^用途：/ });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('button', { name: '剧情攻略', exact: true }).click();
  const favorite = page.getByRole('region', { name: '最爱的网站', exact: true });
  await expect(favorite.getByRole('link', { name: '旧收藏示例', exact: true })).toBeVisible();
  await expect(favorite.getByLabel('使用提示')).toContainText('区服未分类');
  await expect(page.getByRole('region', { name: '筛选网站', exact: true })).toContainText(
    '含 1 个未分类个人网站',
  );
  await page.getByRole('searchbox', { name: '搜索网站', exact: true }).fill('不存在的名称');
  await expect(favorite.getByRole('article')).toHaveCount(0);
});
