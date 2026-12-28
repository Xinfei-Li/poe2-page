import type { Page } from '@playwright/test';
async function expandAllPurposes(page: Page) {
  await expect(page.locator('#favorites')).toBeAttached();
  const groups = await page
    .locator('[data-expand-purpose][aria-expanded="false"]')
    .evaluateAll((buttons) =>
      buttons.map((button) => (button as HTMLElement).dataset.expandPurpose),
    );
  for (const key of groups) await page.locator(`[data-expand-purpose="${key}"]`).click();
}
import { isBanRiskSite } from '../src/scripts/ban-risk.ts';
import { topicGroupFor } from '../src/scripts/topics.ts';
import { primaryPurposeFor, topicGroups } from '../src/scripts/purposes.ts';
import { sortByTier, tierLabels } from '../src/scripts/tiers.ts';
import { tierTags } from '../src/scripts/rating-view.ts';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { expectSiteNavigation } from './site-navigation';
import siteConfig from '../src/data/site-config.json' with { type: 'json' };
import rawNav from '../src/data/catalog.ts';
import {
  languageHints,
  languageLabels,
  type CatalogSite,
  type SiteLanguage,
} from '../src/scripts/types.ts';
import { handleCmsAuth, handleCmsCallback } from '../src/server/cms-oauth.ts';

const publicSites = (rawNav.sites as CatalogSite[]).filter((site) => !site.hidden);
const visibleSites = publicSites.filter((site) => !isBanRiskSite(site));
const expectedSiteCount = visibleSites.length;
const essentialSites = visibleSites.filter(
  (site) => site.homeGroup === 'essential' && site.section === 'websites',
);
const proxySites = visibleSites.filter((site) => site.needsProxy);
const nonProxySite = visibleSites.find((site) => !site.needsProxy);
const downloadSites = visibleSites.filter((site) => site.requiresDownload);
const paidSites = visibleSites.filter((site) => site.hasPaidFeatures);
const authorSite = visibleSites.find((site) => Boolean(site.authorLabel));
const chinaSite = visibleSites.find(
  (site) => site.serverScope === 'china' && Array.isArray(site.topics) && site.topics.length > 0,
);
const globalOnlySite = visibleSites.find((site) => site.serverScope === 'global');
// Sections default to tier order (站长推荐 → 首选 → 好用 → 备选), ties keep editor order.
const expectedFirstSiteId =
  sortByTier(essentialSites.length ? essentialSites : visibleSites)[0]?.id ?? '';
const formerDailyIds = ['cnpoe', 'filterblade', 'pobr', 'webpob', 'usagi-deals', 'devilcat-poe2'];

const shotDir = path.resolve('.local', 'e2e-shots');
mkdirSync(shotDir, { recursive: true });

test.describe('PoE2.page Astro + Sveltia CMS interactive acceptance', () => {
  test('header keeps guide link and existing controls accessible', async ({ page, isMobile }) => {
    await page.goto('/');
    const header = page.locator('.navigation-header');
    const guide = header.getByRole('link', { name: '攻略一图流' });
    const about = header.getByRole('link', { name: '关于本站' });
    await expect(about).toHaveAttribute('href', '#about');
    await expect(guide).toHaveAttribute('href', 'https://guides.poe2.page/');
    await expect(guide).toHaveAttribute('target', '_blank');

    for (const width of isMobile ? [390, 320] : [1280]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(header.locator('nav a')).toHaveText(['攻略一图流', '关于本站']);
      await expect(about).toBeVisible();
      await expect(guide).toBeVisible();
      const fits = await header.locator('h1, nav a, button').evaluateAll((elements) => {
        const boxes = elements.map((el) => el.getBoundingClientRect());
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          boxes.every(
            (box, i) =>
              box.width > 0 &&
              box.left >= 0 &&
              box.right <= innerWidth &&
              boxes
                .slice(0, i)
                .every(
                  (other) =>
                    box.left >= other.right ||
                    box.right <= other.left ||
                    box.top >= other.bottom ||
                    box.bottom <= other.top,
                ),
          )
        );
      });
      expect(fits, `header at ${width}px`).toBe(true);
      await header.screenshot({ path: path.join(shotDir, `header-${width}.png`) });
      await about.click();
      await expect(page).toHaveURL('/#about');
      await expect(page.locator('#about')).toBeInViewport();
      await page.goto('/');
    }
  });

  test('lists each public filter destination once under pickup filters', async ({
    page,
    isMobile,
  }) => {
    const urls = [
      'https://www.pathofexile.com/item-filter/ladder/follower/type/PoE2',
      'https://www.filterblade.xyz/?game=Poe2',
      'https://filtereditor.cn/',
      'https://www.caimogu.cc/user/35425.html',
      'https://www.caimogu.cc/user/63926.html',
      'https://www.caimogu.cc/user/2369615.html',
      'https://www.poe2ggg.com/index.html#filter',
      'https://www.jxpoe.cn/',
      'https://www.bilibili.com/video/BV1yv7z6YEyp/',
    ];
    await page.goto('/');
    await expandAllPurposes(page);
    const catalog = JSON.parse(
      await page.locator('#poe2-catalog-data').innerText(),
    ) as CatalogSite[];
    await page.locator('[data-group-filter="filters"]').click();
    // The filter group splits into ready-made rules and online editors.
    await expect(page.locator('[data-subtopics="filters"]')).toBeVisible();
    await expect(page.locator('[data-subtopics="filters"] [data-topic-filter]')).toHaveText([
      /^全部过滤器/,
      /^现成规则 \d+/,
      /^在线定制 \d+/,
    ]);
    await expect(
      page.locator('[data-subtopics="filters"] [data-topic-filter="all"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-topic-filter="filters"]')).toHaveCount(0);
    for (const url of urls) {
      expect(catalog.filter((site) => site.url === url)).toHaveLength(1);
      const card = page.locator('.website-card').filter({
        has: page.locator(`.website-link[href="${url}"]`),
      });
      await expect(card).toHaveCount(1);
      await expect(card.locator('.website-link')).toBeVisible();
      await expect(card.locator('.card-footer')).toHaveAttribute('href', url);
    }
    for (const topic of ['filter-preset', 'filter-editor'] as const) {
      await page.locator(`[data-topic-filter="${topic}"]`).click();
      const members = visibleSites.filter((site) => site.topics?.includes(topic));
      await expect(page.locator('.website-card')).toHaveCount(members.length);
      await expect(page.locator(`[data-topic-count="${topic}"]`)).toHaveText(
        String(members.length),
      );
    }
    await expect(page.locator('[data-site-id="filterblade"]')).toBeVisible();
    await expect(page.locator('[data-site-id="poe2-filter-ladder"]')).toHaveCount(0);
  });

  test('combines price checking, language and badges and clears empty results', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await expandAllPurposes(page);
    const cards = page.locator('.website-card');
    const payload = JSON.parse(
      await page.locator('#poe2-catalog-data').innerText(),
    ) as CatalogSite[];
    expect(payload.map((site) => site.id)).toEqual(publicSites.map((site) => site.id));
    await page.locator('[data-group-filter="trade"]').click();
    const checks = visibleSites.filter((site) =>
      site.topics?.some((topic) => topicGroupFor(topic) === 'trade'),
    );
    await expect(cards).toHaveCount(checks.length);
    await expect(page.locator('[data-group-count="trade"]')).toHaveText(String(checks.length));
    await page.locator('[data-topic-filter="currency"]').click();
    await expect(page.locator('[data-site-id="lootcharts-poe2"]')).toBeVisible();
    await expect(cards).toHaveCount(
      visibleSites.filter((site) => site.topics?.includes('currency')).length,
    );
    await page.locator('[data-group-filter="crafting"]').click();
    await expect(
      page.locator('[data-subtopics="crafting"] [data-topic-filter="all"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-subtopics="trade"]')).toBeHidden();
    await expect(
      page.locator('[data-subtopics="trade"] [data-topic-filter="cosmetics"]'),
    ).toHaveCount(0);
    await page.locator('[data-subtopics="crafting"] [data-topic-filter="cosmetics"]').click();
    await expect(page.locator('[data-site-id="usagi-deals"]')).toBeVisible();
    await expect(cards).toHaveCount(
      visibleSites.filter((site) => site.topics?.includes('cosmetics')).length,
    );
    await page.locator('[data-topic-filter="planning"]').click();
    await expect(cards).toHaveCount(
      visibleSites.filter((site) => site.topics?.includes('planning')).length,
    );
    await page.locator('[data-group-filter="trade"]').click();
    await page.locator('[data-topic-filter="price-check"]').click();
    const priced = visibleSites.filter((site) => site.topics?.includes('price-check'));
    expect(priced.some((site) => site.id === 'exiled-exchange-2')).toBeTruthy();
    expect(priced.some((site) => site.id === 'poe2-trade')).toBeFalsy();
    await expect(cards).toHaveCount(priced.length);
    await page.locator('#btn-more-filters').click();
    await page
      .getByRole('group', { name: '语言', exact: true })
      .getByRole('button', { name: '含中文（简或繁）', exact: true })
      .click();
    await expect(cards).toHaveCount(priced.filter((site) => site.language !== 'en').length);
    await page.locator('[data-language-filter="en"]').click();
    await page
      .getByRole('group', { name: '大陆访问', exact: true })
      .getByRole('button', { name: '未标直连限制', exact: true })
      .click();
    await page
      .getByRole('group', { name: '下载', exact: true })
      .getByRole('button', { name: '需下载', exact: true })
      .click();
    await page.locator('#btn-more-filters').click();
    await expect(page.locator('#more-filters')).toBeHidden();
    await expect(page.getByRole('button', { name: '移除需下载', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '移除未标直连限制', exact: true })).toBeVisible();
    await expect(page.locator('#more-filter-count')).toHaveText('3');
    await page.locator('#btn-more-filters').click();
    const editorOrder = priced.filter(
      (site) =>
        ['en', 'zh-Hans-en', 'zh-Hant-en', 'all'].includes(site.language) &&
        !site.needsProxy &&
        site.requiresDownload,
    );
    const expected = sortByTier(editorOrder);
    const cardIds = () =>
      cards.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-site-id')));
    await expect(page.getByRole('button', { name: '按推荐档位' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await cardIds()).toEqual(expected.map((site) => site.id));
    await page.getByRole('button', { name: '编辑顺序' }).click();
    expect(await cardIds()).toEqual(editorOrder.map((site) => site.id));
    await page.getByRole('button', { name: '按推荐档位' }).click();
    expect(await cardIds()).toEqual(expected.map((site) => site.id));
    await expect(page.locator('[data-topic-count="price-check"]')).toHaveText(
      String(expected.length),
    );
    await page.locator('#site-search-input').fill('no-such-resource-fixture');
    await expect(cards).toHaveCount(0);
    await page.locator('#btn-reset-filters').click();
    await expect(cards).toHaveCount(expectedSiteCount);
    await expect(page.locator('#more-filter-count')).toBeHidden();
    await expect(page.locator('#active-filters')).toBeEmpty();
    await expect(page.locator('[data-subtopics]:visible')).toHaveCount(0);
    await expect(page.locator('[data-group-filter="all"]')).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/?topic=economy');
    await expect(page.locator('[data-group-filter="trade"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const trading = visibleSites.filter((site) =>
      site.topics?.some((topic) => topicGroupFor(topic) === 'trade'),
    );
    await expect(cards).toHaveCount(trading.length);
    await expect(page.locator('[data-language-filter="any"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // A retired narrow id selects its successor child topic.
    await page.goto('/?topic=exchange');
    await expect(
      page.locator('[data-subtopics="trade"] [data-topic-filter="currency"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(
      visibleSites.filter((site) => site.topics?.includes('currency')).length,
    );
    await page.goto('/?topic=filter-editor');
    await expect(
      page.locator('[data-subtopics="filters"] [data-topic-filter="filter-editor"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    // The retired broad 'filters' id stood for the whole group, so it selects the group.
    await page.goto('/?topic=filters');
    await expect(page.locator('[data-group-filter="filters"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      page.locator('[data-subtopics="filters"] [data-topic-filter="all"]'),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(cards).toHaveCount(
      visibleSites.filter((site) =>
        site.topics?.some((topic) => topicGroupFor(topic) === 'filters'),
      ).length,
    );
  });
  test('opens tier hints and rules, orders cards by tier and switches to editor order', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await expandAllPurposes(page);
    const cards = page.locator('.website-card');
    const summary = cards.first().locator('.site-tier');
    const footer = cards.first().locator('.card-footer');
    const hint = summary.locator('.tier-hint');
    const site = visibleSites.find((s) => s.id === expectedFirstSiteId)!;
    await expect(hint).toBeHidden();
    if (isMobile) await expectSiteNavigation(page, site.url, () => summary.tap());
    else {
      await summary.hover();
      await expect(hint).toBeVisible();
      await page.mouse.move(0, 0);
      await expect(hint).toBeHidden();
      await cards.first().locator('.website-link').focus();
      await page.keyboard.press('Tab');
      await expect(footer).toBeFocused();
      await expect(hint).toBeVisible();
      await expectSiteNavigation(page, site.url, () => footer.press('Enter'));
    }
    await expect(hint).toBeVisible();
    await expect(summary).toHaveAttribute('data-tier', site.tier!);
    await expect(hint.locator('.tier-hint-title')).toHaveText(tierLabels[site.tier!]);
    await expect(hint.locator('.tier-hint-note')).toHaveText(site.rating!.note);
    await expect(hint.locator('.tier-hint-tags > span')).toHaveText(tierTags(site));
    await expect(hint).not.toContainText('★');
    expect(page.context().pages()).toHaveLength(1);
    await page.screenshot({
      path: path.join(shotDir, isMobile ? 'tier-mobile.png' : 'tier-desktop.png'),
    });
    const rules = page.getByRole('button', { name: '推荐档位说明' });
    await expect(page.locator('#rating-rules')).toBeHidden();
    await rules.click();
    await expect(page.locator('#rating-rules')).toContainText('仅供参考');
    await expect(page.locator('#rating-rules .tier-rules dt')).toHaveText([
      '站长推荐',
      '首选',
      '好用',
      '备选',
    ]);
    await expect(page.locator('#rating-rules')).not.toContainText('十分制');
    await page.locator('#rating-rules').screenshot({
      path: path.join(shotDir, isMobile ? 'rules-mobile.png' : 'rules-desktop.png'),
    });
    await rules.click();
    const ranked = sortByTier(visibleSites);
    const ids = () => cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-site-id')));
    await page.locator('#site-search-input').fill('PoE2');
    const filtered = await ids();
    await page.locator('#btn-more-filters').click();
    expect(filtered.length).toBeLessThan(ranked.length);
    expect(filtered).toEqual(ranked.filter((s) => filtered.includes(s.id)).map((s) => s.id));
    await page.getByRole('button', { name: '编辑顺序' }).click();
    expect(await ids()).toEqual(
      visibleSites.filter((s) => filtered.includes(s.id)).map((s) => s.id),
    );
    await page.locator('#site-search-input').fill('');
    // Editor order keeps the catalog order inside every purpose group.
    for (const group of topicGroups) {
      const shown = await page
        .locator(`[data-purpose-group="${group.key}"] .website-card`)
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-site-id')));
      const positions = shown.map((id) => visibleSites.findIndex((s) => s.id === id));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
    await page.getByRole('button', { name: '按推荐档位' }).click();
    await expect(cards.first()).toHaveAttribute('data-site-id', expectedFirstSiteId);
  });
  test('preserves static tier markup and badge alignment across directory views', async ({
    page,
    request,
  }) => {
    const html = await (await request.get('/')).text();
    await page.goto('/');
    await expandAllPurposes(page);
    const initial = await page.evaluate(
      (markup) =>
        Object.fromEntries(
          Array.from(
            new DOMParser()
              .parseFromString(markup, 'text/html')
              .querySelectorAll<HTMLElement>('.website-card'),
            (card) => [card.dataset.siteId!, card.querySelector('.site-tier')!.outerHTML],
          ),
        ),
      html,
    );
    const common = visibleSites.filter((site) => site.section === 'websites' && !site.homeGroup);
    const defaultCommonCount = topicGroups.reduce(
      (sum, group) =>
        sum + Math.min(6, common.filter((site) => primaryPurposeFor(site) === group.key).length),
      0,
    );
    expect(Object.keys(initial)).toHaveLength(
      expectedSiteCount - common.length + defaultCommonCount,
    );
    const hydrated = await page
      .locator('.website-card')
      .evaluateAll((cards) =>
        Object.fromEntries(
          cards.map((card) => [
            (card as HTMLElement).dataset.siteId!,
            card.querySelector('.site-tier')!.outerHTML,
          ]),
        ),
      );
    expect(Object.keys(hydrated)).toHaveLength(expectedSiteCount);
    for (const [id, markup] of Object.entries(initial)) expect(hydrated[id]).toBe(markup);
    const expectedRatings = { ...hydrated, ...initial };
    await page.locator('[data-toggle-fav]').first().click();
    for (const size of ['small', 'large', 'medium']) {
      await page.locator(`[data-card-size-btn="${size}"]`).click();
      const invalid = await page.locator('.website-card').evaluateAll(
        (cards, expected) =>
          cards
            .filter((card) => {
              const rating = card.querySelector('.site-tier')!;
              const score = rating.getBoundingClientRect();
              const badges = card.querySelector('.card-badges')!.getBoundingClientRect();
              const favorite = card.querySelector('.favorite-button')!.getBoundingClientRect();
              const language = getComputedStyle(card.querySelector('.language-badge')!);
              return (
                rating.outerHTML !== expected[(card as HTMLElement).dataset.siteId!] ||
                score.right > badges.left + 1 ||
                Math.abs(score.top + score.height / 2 - badges.top - badges.height / 2) > 1 ||
                favorite.bottom > score.top ||
                language.borderTopWidth !== '0px' ||
                language.fontSize !== '13px' ||
                language.fontWeight !== '400'
              );
            })
            .map((card) => (card as HTMLElement).dataset.siteId),
        expectedRatings,
      );
      expect(invalid).toEqual([]);
    }
  });
  test('renders migrated production catalog, filters by scope/topic/search, and stays responsive', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await expandAllPurposes(page);

    // Only public entries may be embedded in the homepage, including its client-side catalog.
    const embedded = JSON.parse(await page.locator('#poe2-catalog-data').innerText());
    expect(embedded.map((site: CatalogSite) => site.id)).toEqual(
      publicSites.map((site) => site.id),
    );
    const cards = page.locator('#directory-panel .website-card');
    await expect(cards).toHaveCount(expectedSiteCount);
    await expect(cards.first()).toHaveAttribute('data-site-id', expectedFirstSiteId);
    if (authorSite) {
      await expect(page.locator(`[data-site-id="${authorSite.id}"]`)).toContainText(
        authorSite.authorLabel!,
      );
    }
    const sampleLinkedSite = visibleSites[0];
    await expect(
      page.locator(`[data-site-id="${sampleLinkedSite.id}"] a.website-link`),
    ).toHaveAttribute('href', sampleLinkedSite.url);
    // No retired public guestbook
    await expect(page.locator('#guestbook')).toHaveCount(0);

    // Caption no longer mentions local-only favorites; add/backup header actions are gone
    await expect(page.locator('.directory-caption')).toHaveText(
      '精选 PoE2 常用工具、资料库与攻略社区',
    );
    await expect(page.locator('#btn-open-add-site')).toHaveCount(0);
    await expect(page.locator('#btn-open-backup')).toHaveCount(0);
    await expect(page.locator('#dialog-add-site')).toHaveCount(0);
    await expect(page.locator('#dialog-backup')).toHaveCount(0);

    // Default view: numbered essentials and common sites without duplicates; no daily picks.
    await expect(page.locator('#daily-picks')).toHaveCount(0);
    await expect(page.locator('a[href="#daily-picks"]')).toHaveCount(0);
    await expect(page.locator('#essentials .section-number')).toHaveText('02');
    await expect(page.locator('#essentials h2')).toHaveText('核心必备');
    await expect(page.locator('#essentials .website-card')).toHaveCount(essentialSites.length);
    await expect(page.locator('#essentials .website-card').first()).toHaveAttribute(
      'data-site-id',
      'poe2db',
    );
    await expect(page.locator('#websites .section-number')).toHaveText('03');
    await expect(page.locator('#websites .website-card')).toHaveCount(
      expectedSiteCount - essentialSites.length,
    );
    for (const id of formerDailyIds) {
      await expect(page.locator(`#websites [data-site-id="${id}"]`)).toHaveAttribute(
        'data-tier',
        'editor',
      );
    }
    for (const site of essentialSites) {
      await expect(page.locator(`#essentials [data-site-id="${site.id}"]`)).toHaveCount(1);
      await expect(page.locator(`#websites [data-site-id="${site.id}"]`)).toHaveCount(0);
    }

    // Proxy plane icon only on sites flagged needsProxy, left of the language badge
    await expect(page.locator('.proxy-badge')).toHaveCount(proxySites.length);
    for (const site of proxySites) {
      const badges = page.locator(`[data-site-id="${site.id}"] .card-badges`);
      await expect(badges.locator('.proxy-badge')).toHaveCount(1);
      const proxyBox = await badges.locator('.proxy-badge').boundingBox();
      const langBox = await badges.locator('.language-badge').boundingBox();
      expect(proxyBox!.x + proxyBox!.width).toBeLessThanOrEqual(langBox!.x + 1);
    }
    if (nonProxySite) {
      await expect(page.locator(`[data-site-id="${nonProxySite.id}"] .proxy-badge`)).toHaveCount(0);
    }

    // Language badge hover tooltip and shorthand from the live catalog.
    const checkedLangs = new Set<string>();
    for (const site of visibleSites) {
      const lang = site.language as SiteLanguage;
      if (checkedLangs.has(lang)) continue;
      checkedLangs.add(lang);
      const badge = page.locator(`[data-site-id="${site.id}"] .language-badge`);
      await expect(badge).toHaveText(languageLabels[lang]);
      await expect(badge).toHaveAttribute('data-tooltip', languageHints[lang]);
    }
    expect(checkedLangs.size).toBeGreaterThanOrEqual(3);

    // Download badge (with disclaimer tooltip) & paid features coin badge
    await expect(page.locator('.download-badge')).toHaveCount(downloadSites.length);
    for (const site of downloadSites) {
      await expect(page.locator(`[data-site-id="${site.id}"] .download-badge`)).toHaveAttribute(
        'data-tooltip',
        /本站不对安全性负责/,
      );
    }
    await expect(page.locator('.paid-badge')).toHaveCount(paidSites.length);
    for (const site of paidSites) {
      await expect(page.locator(`[data-site-id="${site.id}"] .paid-badge`)).toHaveAttribute(
        'data-tooltip',
        /付费解锁功能/,
      );
    }

    // Footer 4-item aligned row: brand | privacy dropdown | about dropdown | Bilibili + contact
    const footer = page.locator('footer.navigation-footer');
    const privacyBtn = page.locator('#btn-toggle-privacy');
    const aboutBtn = page.locator('#btn-toggle-about');
    const privacyPanel = page.locator('#panel-privacy');
    const aboutPanel = page.locator('#panel-about');
    await expect(footer).toBeVisible();
    await expect(privacyBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(aboutBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(privacyPanel).toBeHidden();
    await expect(aboutPanel).toBeHidden();

    if (testInfo.project.name === 'desktop') {
      await footer.scrollIntoViewIfNeeded();
      const brandBox = await footer.locator('.footer-brand').boundingBox();
      const privacyBox = await privacyBtn.boundingBox();
      const aboutBox = await aboutBtn.boundingBox();
      const ownerBox = await footer.locator('.footer-owner-links').boundingBox();
      expect(brandBox && privacyBox && aboutBox && ownerBox).toBeTruthy();
      expect(brandBox!.x).toBeLessThan(privacyBox!.x);
      expect(privacyBox!.x).toBeLessThan(aboutBox!.x);
      expect(aboutBox!.x).toBeLessThan(ownerBox!.x);
      const centerY = (b: { y: number; height: number }) => b.y + b.height / 2;
      expect(Math.abs(centerY(brandBox!) - centerY(privacyBox!))).toBeLessThanOrEqual(4);
      expect(Math.abs(centerY(privacyBox!) - centerY(aboutBox!))).toBeLessThanOrEqual(4);
      expect(Math.abs(centerY(aboutBox!) - centerY(ownerBox!))).toBeLessThanOrEqual(4);
      await page.screenshot({ path: path.join(shotDir, 'desktop-footer-collapsed.png') });
    }

    await aboutBtn.click();
    await expect(aboutBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(aboutPanel).toBeVisible();
    await expect(aboutPanel).toContainText('关于poe2.page，以及我的初衷');
    await expect(aboutPanel).toContainText('愿知识自由流通，愿分享不被辜负。');
    await expect(aboutPanel).toContainText('—— 流放黄页 · 墨客');

    if (testInfo.project.name === 'desktop') {
      await footer.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(shotDir, 'desktop-footer-about-open.png') });
    }

    await privacyBtn.click();
    await expect(privacyBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(privacyPanel).toBeVisible();
    await expect(aboutPanel).toBeHidden();

    if (testInfo.project.name === 'desktop') {
      await page.evaluate(() => window.scrollTo(0, 0));
    }

    // No horizontal overflow on desktop or mobile
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);

    await page.screenshot({
      path: path.join(shotDir, `${testInfo.project.name}-home.png`),
      fullPage: false,
    });
    if (testInfo.project.name === 'desktop' && proxySites[0]) {
      await page
        .locator(`[data-site-id="${proxySites[0].id}"]`)
        .screenshot({ path: path.join(shotDir, 'desktop-proxy-card.png') });
    }

    // 2. Scope filter (china) — default groups collapse during active filter
    await page.locator('[data-scope-filter="china"]').click();
    await expect(page.locator('#filter-feedback')).toBeVisible();
    await expect(page.locator('#daily-picks')).toHaveCount(0);
    await expect(page.locator('#essentials')).toHaveCount(0);
    if (chinaSite) {
      await expect(page.locator(`[data-site-id="${chinaSite.id}"]`)).toBeVisible();
    }
    if (globalOnlySite) {
      await expect(page.locator(`[data-site-id="${globalOnlySite.id}"]`)).toHaveCount(0);
    }

    // 3. Regular purposes are directly available; risk remains hidden until opted in.
    for (const group of topicGroups) {
      const button = page.locator(`[data-group-filter="${group.key}"]`);
      if (group.key === 'ban-risk') await expect(button).toBeHidden();
      else await expect(button).toBeVisible();
    }
    const targetTopic = chinaSite?.topics[0] ?? 'tools';
    await page.locator(`[data-group-filter="${topicGroupFor(targetTopic)}"]`).click();
    await page.locator(`[data-topic-filter="${targetTopic}"]`).click();
    if (chinaSite) {
      await expect(page.locator(`[data-site-id="${chinaSite.id}"]`)).toBeVisible();
    }
    await expect(page.locator('#filter-summary')).toHaveAttribute(
      'aria-label',
      /当前匹配 \d+ 个网站/,
    );

    // 4. Search filter + reset — default groups restore on reset
    await page.locator('#btn-reset-filters').click();
    await expect(page.locator('#filter-feedback')).toBeHidden();
    await expect(page.locator('#essentials .website-card')).toHaveCount(essentialSites.length);
    await expect(page.locator('#directory-panel .website-card')).toHaveCount(expectedSiteCount);

    const searchTarget = visibleSites[0];
    await page.locator('#site-search-input').fill(searchTarget.title);
    await expect(
      page.locator(`#directory-panel [data-site-id="${searchTarget.id}"]`),
    ).toBeVisible();
    await page.locator('#btn-reset-filters').click();
    await expect(page.locator('#directory-panel .website-card')).toHaveCount(expectedSiteCount);
  });

  test('restores legacy localStorage contract, toggles favorites/card size', async ({ page }) => {
    const seedFavSite = visibleSites[0];
    const toggleFavSite = visibleSites.find((site) => site.id !== seedFavSite.id) ?? seedFavSite;

    // Seed legacy poe2.page.navigation.v1 before navigation
    const hiddenIds = rawNav.sites.filter((site) => site.hidden).map((site) => site.id);
    await page.addInitScript(
      (seedIds: string[]) => {
        if (!window.localStorage.getItem('poe2.page.navigation.v1')) {
          window.localStorage.setItem(
            'poe2.page.navigation.v1',
            JSON.stringify({
              version: 1,
              size: 'large',
              favorites: [...seedIds, 'custom:legacy-1'],
              websites: [
                {
                  id: 'custom:legacy-1',
                  title: '旧版个人笔记',
                  url: 'https://example.org/poe2-legacy',
                  description: '保留旧版浏览器个人存档',
                  language: 'zh-Hans',
                  serverScope: 'universal',
                  topics: ['builds'],
                },
              ],
            }),
          );
        }
      },
      [seedFavSite.id, ...hiddenIds],
    );

    await page.goto('/');
    await expandAllPurposes(page);

    // Legacy size + favorites + custom site restored cleanly
    await expect(page.locator('#poe2-app-root')).toHaveAttribute('data-card-size', 'large');
    await expect(page.locator('#favorites .website-card')).toHaveCount(2);
    await expect(page.locator(`#favorites [data-site-id="${seedFavSite.id}"]`)).toBeVisible();
    await expect(page.locator('#favorites [data-site-id="custom:legacy-1"]')).toBeVisible();
    // The retired 'builds' topic reads back as its successor tag.
    await expect(page.locator('#favorites [data-site-id="custom:legacy-1"]')).toContainText(
      'BD 参考',
    );

    // Switch card size to small and verify persistence
    await page.locator('[data-card-size-btn="small"]').click();
    await expect(page.locator('#poe2-app-root')).toHaveAttribute('data-card-size', 'small');
    const storedAfterSize = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('poe2.page.navigation.v1') || '{}'),
    );
    expect(storedAfterSize.size).toBe('small');
    expect(storedAfterSize.websites[0].topics).toEqual(['build-ref']);

    // Toggle favorite on a second visible site
    await page.locator(`[data-toggle-fav="${toggleFavSite.id}"]`).click();
    await expect(page.locator(`#favorites [data-site-id="${toggleFavSite.id}"]`)).toBeVisible();
  });

  test('contact modal displays static Email, Bilibili, Douyin, and GitHub cards with silhouette icons and no form/Turnstile', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await expandAllPurposes(page);
    await page.locator('[data-open-contact]').first().click();

    const dialog = page.locator('#dialog-contact');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('form')).toHaveCount(0);
    await expect(dialog.locator('#contact-turnstile-widget')).toHaveCount(0);

    for (const channel of ['email', 'bilibili', 'douyin', 'github']) {
      const card = dialog.locator(`[data-channel="${channel}"]`);
      await expect(card).toBeVisible();
      await expect(card.locator('svg.contact-channel-icon')).toBeVisible();
    }

    for (const href of [
      `mailto:${siteConfig.contactEmail}`,
      siteConfig.bilibiliUrl,
      siteConfig.douyinUrl,
      siteConfig.githubUrl,
    ]) {
      await expect(dialog.locator(`a[href=${JSON.stringify(href)}]`)).toBeVisible();
    }
    await expect(dialog.locator('#btn-copy-email')).toHaveAttribute(
      'data-copy-text',
      siteConfig.contactEmail,
    );
    await expect(dialog.locator('#btn-copy-douyin')).toHaveAttribute(
      'data-copy-text',
      siteConfig.douyinId,
    );
    for (const label of [siteConfig.bilibiliLabel, siteConfig.douyinLabel, siteConfig.douyinId]) {
      await expect(dialog).toContainText(label);
    }

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: path.join(shotDir, 'desktop-contact-static.png') });
    }

    // Keyboard Escape closes the native contact dialog cleanly
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('Sveltia CMS /admin/ loads monitoring bar + config.yml and completes real postMessage OAuth handshake fixture', async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    const origin = new URL(baseURL!).origin;

    await page.goto('/admin');
    const editor = page.frameLocator('iframe[title="Sveltia CMS"]');
    await expect(editor.locator('link[rel="cms-config-url"]')).toHaveAttribute(
      'href',
      '/admin/config.yml',
    );
    await expect(editor.getByRole('button', { name: /GitHub/i }).first()).toBeVisible();
    await expect(page.locator('.poe2-admin-bar')).toBeVisible();
    await expect(page.locator('a[href*="web-analytics"]')).toBeVisible();
    await expect(page.locator('a[href*="observability"]')).toBeVisible();
    await expect(page.locator('#local-safety-banner')).toBeVisible();

    const configRes = await page.request.get('/admin/config.yml');
    expect(configRes.status()).toBe(200);
    const configText = await configRes.text();
    expect(configText).toContain('auth_endpoint: /api/cms/auth');
    expect(configText).not.toMatch(/client_secret/i);

    if (testInfo.project.name === 'desktop') {
      await page.screenshot({ path: path.join(shotDir, 'desktop-admin.png') });
    }

    // Exercise REAL src/server/cms-oauth.ts handshake HTML in a real browser popup window
    const testOAuthEnv = {
      GITHUB_OAUTH_CLIENT_ID: 'e2e-client-id',
      GITHUB_OAUTH_CLIENT_SECRET: 'e2e-client-secret',
      CMS_ALLOWED_ORIGIN: origin,
      CMS_GITHUB_REPO: 'Xinfei-Li/poe2-page',
      CMS_GITHUB_SCOPE: 'public_repo',
    };
    const authRes = await handleCmsAuth(new Request(`${origin}/api/cms/auth`), testOAuthEnv);
    expect(authRes.status).toBe(302);
    const stateCookie = (authRes.headers.get('set-cookie') || '').split(';')[0];
    const state = new URL(authRes.headers.get('location') || '').searchParams.get('state') || '';

    const callbackRes = await handleCmsCallback(
      new Request(`${origin}/api/cms/callback?code=e2e_code&state=${encodeURIComponent(state)}`, {
        headers: { Cookie: stateCookie },
      }),
      testOAuthEnv,
      {
        fetchImpl: async (url) => {
          if (String(url).includes('access_token')) {
            return new Response(JSON.stringify({ access_token: 'gho_e2e_fixture_token' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(
            JSON.stringify({
              full_name: 'Xinfei-Li/poe2-page',
              permissions: { push: true, admin: false },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );
    expect(callbackRes.status).toBe(200);
    const callbackHtml = await callbackRes.text();

    await context.route('**/__e2e-oauth-callback-fixture', async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': callbackRes.headers.get('content-security-policy') || '',
        },
        body: callbackHtml,
      });
    });

    const receivedTokenMessage = await page.evaluate(() => {
      return new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('OAuth handshake timeout')), 5000);
        function onMsg(event: MessageEvent) {
          if (event.origin !== window.location.origin) return;
          if (event.data === 'authorizing:github') {
            (event.source as Window)?.postMessage('authorizing:github', event.origin);
          } else if (
            typeof event.data === 'string' &&
            event.data.startsWith('authorization:github:')
          ) {
            clearTimeout(timeout);
            window.removeEventListener('message', onMsg);
            resolve(event.data);
          }
        }
        window.addEventListener('message', onMsg);
        window.open('/__e2e-oauth-callback-fixture', 'oauth-e2e', 'width=500,height=600');
      });
    });

    expect(receivedTokenMessage).toBe(
      'authorization:github:success:{"token":"gho_e2e_fixture_token","provider":"github"}',
    );

    // Also verify non-collaborator 403 error handshake never leaks token in browser popup
    const authRes2 = await handleCmsAuth(new Request(`${origin}/api/cms/auth`), testOAuthEnv);
    const stateCookie2 = (authRes2.headers.get('set-cookie') || '').split(';')[0];
    const state2 = new URL(authRes2.headers.get('location') || '').searchParams.get('state') || '';
    const deniedRes = await handleCmsCallback(
      new Request(
        `${origin}/api/cms/callback?code=e2e_denied&state=${encodeURIComponent(state2)}`,
        {
          headers: { Cookie: stateCookie2 },
        },
      ),
      testOAuthEnv,
      {
        fetchImpl: async (url) => {
          if (String(url).includes('access_token')) {
            return new Response(JSON.stringify({ access_token: 'gho_never_leak_this' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          return new Response(
            JSON.stringify({
              full_name: 'Xinfei-Li/poe2-page',
              permissions: { pull: true, push: false, admin: false },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );
    expect(deniedRes.status).toBe(403);
    const deniedHtml = await deniedRes.text();
    await context.route('**/__e2e-oauth-denied-fixture', async (route) => {
      await route.fulfill({
        status: 403,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': deniedRes.headers.get('content-security-policy') || '',
        },
        body: deniedHtml,
      });
    });
    // Verify the actual CMS opens our configured endpoint and accepts the callback handshake.
    const endpoint = new URL('/api/cms/auth', origin);
    await context.route(
      (url) => url.origin === origin && url.pathname === endpoint.pathname,
      async (route) => {
        await route.fulfill({ status: 200, contentType: 'text/html', body: deniedHtml });
      },
    );
    const authRequest = context.waitForEvent(
      'request',
      (request) => new URL(request.url()).pathname === endpoint.pathname,
    );
    const authPopup = page.waitForEvent('popup');
    await editor
      .getByRole('button', { name: /GitHub/i })
      .first()
      .click();
    const popup = await authPopup;
    const popupUrl = new URL((await authRequest).url());
    expect(popupUrl.origin).toBe(origin);
    expect(popupUrl.searchParams.get('provider')).toBe('github');
    await expect.poll(() => popup.isClosed()).toBe(true);

    const deniedMessage = await page.evaluate(() => {
      return new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Denied OAuth handshake timeout')), 5000);
        function onMsg(event: MessageEvent) {
          if (event.origin !== window.location.origin) return;
          if (event.data === 'authorizing:github') {
            (event.source as Window)?.postMessage('authorizing:github', event.origin);
          } else if (
            typeof event.data === 'string' &&
            event.data.startsWith('authorization:github:')
          ) {
            clearTimeout(timeout);
            window.removeEventListener('message', onMsg);
            resolve(event.data);
          }
        }
        window.addEventListener('message', onMsg);
        window.open('/__e2e-oauth-denied-fixture', 'oauth-e2e-denied', 'width=500,height=600');
      });
    });
    expect(deniedMessage).toContain('authorization:github:error:');
    expect(deniedMessage).not.toContain('gho_never_leak_this');
  });

  test('enforces poe2.page domain boundary, archived-site 404 isolation, and fail-closed 503 APIs on local wrangler dev', async ({
    request,
  }) => {
    for (const retiredOrSeparated of [
      '/xinfei',
      '/xinfei/',
      '/xinfei/nested/path',
      '/portal-assets',
      '/portal-assets/',
      '/portal-assets/portal.css',
      '/unknown/path',
      '/market/',
      '/_market/',
      '/atlas/',
      '/poe2_leveling_guide.html',
      '/api/contact',
      '/api/guestbook',
      '/api/guestbook/admin',
    ]) {
      const res = await request.get(retiredOrSeparated);
      expect(res.status(), retiredOrSeparated).toBe(404);
    }

    expect((await request.post('/api/contact')).status()).toBe(404);
    expect((await request.get('/api/cms/auth', { maxRedirects: 0 })).status()).toBe(503);
    expect((await request.get('/api/cms/callback', { maxRedirects: 0 })).status()).toBe(503);
  });
});
