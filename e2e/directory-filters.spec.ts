import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import rawNav from '../src/data/catalog.ts';
import { topicGroups } from '../src/scripts/topics.ts';
import { isBanRiskSite } from '../src/scripts/ban-risk.ts';
import { expectSiteNavigation } from './site-navigation';

const sites = rawNav.sites.filter((site) => !site.hidden && !isBanRiskSite(site));
const recommended = sites.filter((site) => site.tier === 'editor');
const shots = path.resolve('.local/filter-redesign');
mkdirSync(shots, { recursive: true });

test('keeps direct filters in two mobile rows and puts all secondary controls in More', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(
    isMobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
  );
  await page.goto('/');
  await expect(page.locator('#filter-summary')).toHaveAttribute(
    'aria-label',
    `当前匹配 ${sites.length} 个网站`,
  );
  await expect(page.locator('#filter-summary')).toBeVisible();
  await expect(page.locator('#more-filters')).toBeHidden();
  await expect(page.locator('.navigation-filters select')).toHaveCount(0);
  await expect(page.locator('.filter-tiers .filter-label')).toHaveCount(0);
  const tier = page.getByRole('button', { name: '站长推荐', exact: true });
  await expect(tier).toHaveAttribute('aria-label', '站长推荐');
  const face = tier.locator('.tier-face');
  await expect(face).toBeVisible();
  await expect(face).toHaveAttribute('aria-hidden', 'true');
  expect(await face.innerHTML()).toBe(
    await page.locator('.site-tier[data-tier="editor"] .tier-face').first().innerHTML(),
  );
  const iconSize = await face.evaluate((icon) => ({
    width: icon.getBoundingClientRect().width,
    fontSize: Number.parseFloat(getComputedStyle(icon.parentElement!).fontSize),
  }));
  expect(iconSize.width).toBeCloseTo(iconSize.fontSize * 1.5);
  for (const group of topicGroups) {
    const button = page.getByRole('button', { name: group.label, exact: true });
    if (group.key === 'ban-risk') await expect(button).toBeHidden();
    else await expect(button).toBeVisible();
  }
  const filters = page.locator('.navigation-filters');
  if (isMobile) expect((await filters.boundingBox())!.height).toBeLessThanOrEqual(100);
  expect(await filters.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: path.join(shots, `after-${isMobile ? 'mobile' : 'desktop'}.png`) });
  const more = page.locator('#btn-more-filters');
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  for (const label of ['语言', '下载', '付费', '大陆访问', '排序']) {
    await expect(page.getByRole('group', { name: label, exact: true })).toBeVisible();
  }
  await page.screenshot({
    path: path.join(shots, `after-${isMobile ? 'mobile' : 'desktop'}-more.png`),
  });
  await page.getByRole('button', { name: '含英文', exact: true }).focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#more-filters')).toBeHidden();
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  // The whole control set remains inside the viewport, including expanded controls.
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await more.click();
    expect(await filters.evaluate((el) => el.scrollWidth <= el.clientWidth), `${width}px`).toBe(
      true,
    );
    const outside = await filters.locator('button:visible').evaluateAll((buttons) =>
      buttons
        .filter((button) => {
          const box = button.getBoundingClientRect();
          return box.left < 0 || box.right > innerWidth;
        })
        .map((button) => button.textContent),
    );
    expect(outside, `${width}px`).toEqual([]);
    await more.click();
  }
});

test('combines recommendation with scope and language, removes chips, and restores the archive', async ({
  page,
}) => {
  const favorite = recommended[0];
  const archive = {
    version: 1,
    size: 'medium',
    favorites: [favorite.id],
    websites: [
      {
        id: 'custom:legacy',
        title: 'Legacy tool',
        description: '',
        url: 'https://example.com/legacy',
        language: 'en',
        topics: ['builds'],
      },
    ],
  };
  await page.addInitScript(
    (value) => localStorage.setItem('poe2.page.navigation.v1', JSON.stringify(value)),
    archive,
  );
  await page.goto('/');
  const tier = page.locator('[data-tier-filter="editor"]');
  await expect(tier.locator('.tier-face')).toBeVisible();
  await expect(tier.locator('.tier-face')).toHaveCSS('stroke', 'rgb(186, 189, 182)');
  await tier.click();
  await expect(tier).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(0, 0);
  await expect(tier.locator('.tier-face')).toBeVisible();
  await expect(tier.locator('.tier-face')).toHaveCSS('stroke', 'rgb(240, 216, 167)');
  await expect(page.locator('.website-card')).toHaveCount(recommended.length);
  await expect(page.locator(`#favorites [data-site-id="${favorite.id}"]`)).toHaveCount(1);
  await expect(page.locator('[data-site-id="custom:legacy"]')).toHaveCount(0);
  await page.locator('[data-scope-filter="global"]').click();
  await page.locator('#btn-more-filters').click();
  await page.locator('[data-language-filter="en"]').click();
  await page.locator('#btn-more-filters').click();
  const expected = recommended.filter(
    (site) =>
      ['global', 'universal'].includes(site.serverScope) &&
      ['en', 'zh-Hans-en', 'zh-Hant-en', 'all'].includes(site.language),
  );
  await expect(page.locator('.website-card')).toHaveCount(expected.length);
  const ids = await page
    .locator('.website-card')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-site-id')).sort());
  expect(ids).toEqual(expected.map((site) => site.id).sort());
  await expect(page.locator('#filter-summary')).toHaveAttribute(
    'aria-label',
    `当前匹配 ${expected.length} 个网站`,
  );
  await page.getByRole('button', { name: '移除含英文', exact: true }).click();
  await expect(page.locator('[data-language-filter="any"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(tier).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-scope-filter="global"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '移除国际服', exact: true }).click();
  const remove = page.getByRole('button', { name: '移除站长推荐', exact: true });
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#filter-feedback')).toBeHidden();
  await expect(page.locator('[data-scope-filter="all"]')).toBeFocused();
  await expect(page.locator('[data-site-id="custom:legacy"]')).toHaveCount(1);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('poe2.page.navigation.v1')!)),
  ).toEqual(archive);
  await tier.click();
  await tier.click();
  await expect(tier).toHaveAttribute('aria-pressed', 'false');
  await tier.click();
  const link = page.locator(`[data-site-id="${favorite.id}"] .website-link`);
  await expectSiteNavigation(page, favorite.url, () => link.click());
  await page.locator('#btn-reset-filters').click();
  await expect(tier).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#filter-summary')).toHaveAttribute(
    'aria-label',
    `当前匹配 ${sites.length + 1} 个网站`,
  );
});

test('keeps old topic URLs until their condition is removed and clears group children together', async ({
  page,
}) => {
  await page.goto('/?topic=exchange&keep=1#websites');
  await expect(page.locator('[data-topic-filter="currency"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('[data-tier-filter="editor"]').click();
  await page.getByRole('button', { name: '移除站长推荐', exact: true }).click();
  await expect(page).toHaveURL(/topic=exchange&keep=1#websites$/);
  await page.getByRole('button', { name: '移除通货行情', exact: true }).click();
  await expect(page.locator('[data-group-filter="trade"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/\?keep=1#websites$/);
  await page.locator('[data-topic-filter="currency"]').click();
  await page.getByRole('button', { name: '移除交易与查价', exact: true }).click();
  await expect(page.locator('[data-subtopics]:visible')).toHaveCount(0);
  await expect(page.locator('#active-filters')).toBeEmpty();
  await page.locator('[data-group-filter="trade"]').click();
  await page.locator('[data-group-filter="trade"]').click();
  await expect(page.locator('[data-group-filter="all"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#site-search-input').fill('<unknown-filter>');
  await expect(page.locator('.website-card')).toHaveCount(0);
  await expect(page.locator('#filter-summary')).toHaveAttribute('aria-label', '当前匹配 0 个网站');
  await page.getByRole('button', { name: '移除搜索：<unknown-filter>', exact: true }).click();
  await expect(page.locator('#site-search-input')).toHaveValue('');
  await expect(page.locator('#filter-summary')).toHaveAttribute(
    'aria-label',
    `当前匹配 ${sites.length} 个网站`,
  );
});
