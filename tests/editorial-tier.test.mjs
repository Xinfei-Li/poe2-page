import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import nav from '../src/data/catalog.ts';
import { buildDirectorySections } from '../src/scripts/filters.ts';
import { purposeSections } from '../src/scripts/purposes.ts';
import { renderTier, tierTags } from '../src/scripts/rating-view.ts';
import { renderCardHtml } from '../src/scripts/card-view.ts';
import {
  siteTiers,
  sortByTier,
  tierFace,
  tierFor,
  tierLabels,
  tierMeanings,
} from '../src/scripts/tiers.ts';
import { validateNavigationSite } from '../src/server/navigation-schema.ts';
import { isBanRiskSite } from '../src/scripts/ban-risk.ts';

test('every catalog entry has its required tier policy and a one-line note', () => {
  for (const site of nav.sites) {
    if (isBanRiskSite(site)) assert.equal('tier' in site, false, site.id);
    else assert.ok(siteTiers.includes(site.tier), site.id);
    if (site.rating) assert.ok(site.rating.note.trim(), site.id);
  }
  assert.ok(!nav.sites.some((site) => site.homeGroup === 'daily'));
  const editor = nav.sites.filter((site) => site.tier === 'editor').map((site) => site.id);
  assert.deepEqual(editor.sort(), [
    'cnpoe',
    'devilcat-poe2',
    'filterblade',
    'lakemem0ry-poe2-tools',
    'lpy-atlas-encyclopedia',
    'pobr',
    'poe-overlay-ii',
    'poe2db',
    'usagi-deals',
    'webpob',
  ]);
});

test('tier labels, meanings and line faces are defined high to low and distinct', () => {
  assert.deepEqual(siteTiers, ['editor', 'first', 'good', 'backup']);
  assert.deepEqual(
    siteTiers.map((tier) => tierLabels[tier]),
    ['站长推荐', '首选', '好用', '备选'],
  );
  const faces = siteTiers.map(tierFace);
  assert.equal(new Set(faces).size, 4);
  for (const face of faces) {
    assert.match(face, /width="24" height="24"/);
    assert.match(face, /<circle cx="12" cy="12" r="10"\/>/);
    assert.doesNotMatch(face, /polygon/, 'no star shapes');
  }
  for (const tier of siteTiers) assert.ok(tierMeanings[tier].trim());
  assert.equal(tierFor({}), 'good');
  assert.equal(tierFor({ tier: 'unknown' }), 'good');
});

test('sortByTier is stable within a tier and puts personal links last', () => {
  const sites = [
    { id: 'a', tier: 'good' },
    { id: 'b', tier: 'backup' },
    { id: 'c', tier: 'editor' },
    { id: 'custom:x', custom: true },
    { id: 'd', tier: 'good' },
    { id: 'e' },
    { id: 'f', tier: 'first' },
    { id: 'g', tier: 'editor' },
  ];
  assert.deepEqual(
    sortByTier(sites).map((site) => site.id),
    ['c', 'g', 'f', 'a', 'd', 'e', 'b', 'custom:x'],
  );
  assert.deepEqual(
    sites.map((site) => site.id),
    ['a', 'b', 'c', 'custom:x', 'd', 'e', 'f', 'g'],
    'input is not mutated',
  );
});

test('purpose groups default to tier order and keep editor order when asked', () => {
  const order = { editor: 0, first: 1, good: 2, backup: 3 };
  const [, ...tierSections] = buildDirectorySections(nav.sites, [], []);
  for (const section of tierSections) {
    for (const group of purposeSections(section.sites, false)) {
      const ranks = group.sites.map((site) => order[site.tier]);
      assert.deepEqual(
        ranks,
        [...ranks].sort((a, b) => a - b),
        `${section.id}/${group.key}`,
      );
    }
  }
  // Every editor pick is visible before the "展开其余" fold of its purpose group.
  const websites = tierSections.find((section) => section.id === 'websites');
  const visible = purposeSections(websites.sites, true).flatMap((group) => group.sites);
  for (const site of websites.sites.filter((site) => site.tier === 'editor')) {
    assert.ok(visible.includes(site), site.id);
  }
  const publicIds = nav.sites.filter((site) => !site.hidden).map((site) => site.id);
  const editorOrder = buildDirectorySections(nav.sites, [], [], { order: 'editor' });
  for (const section of editorOrder.slice(1)) {
    const ids = section.sites.map((site) => site.id);
    const positions = ids.map((id) => publicIds.indexOf(id));
    assert.deepEqual(
      positions,
      [...positions].sort((a, b) => a - b),
      section.id,
    );
  }
});

test('tier hint shows the tier, the note and objective tags only', () => {
  const site = {
    tier: 'first',
    rating: { note: '一句<点评>', fit: 5, reliability: 5, ease: 5 },
    language: 'zh-Hans-en',
    hasPaidFeatures: true,
    requiresDownload: true,
    needsProxy: true,
  };
  assert.deepEqual(tierTags(site), ['简体中文、英文', '部分付费', '需下载', '需梯子']);
  assert.deepEqual(tierTags({ language: 'en' }), ['英文', '免费', '网页']);
  const html = renderTier(site);
  assert.match(html, /class="site-tier" data-tier="first"/);
  assert.match(html, /aria-label="首选"/);
  assert.match(
    html,
    /<span class="tier-hint" role="tooltip"><span class="tier-hint-title">首选<\/span>/,
  );
  assert.match(html, /<span class="tier-hint-note">一句&lt;点评&gt;<\/span>/);
  assert.match(
    html,
    /aria-description="一句&lt;点评&gt;；简体中文、英文、部分付费、需下载、需梯子"/,
  );
  assert.doesNotMatch(html, /\d+(\.\d)?\s*(分|星)|★|☆/, 'no ten-point score or stars');
  assert.doesNotMatch(renderTier({ ...site, rating: undefined }), /tier-hint-note/);
  assert.equal(renderTier({ ...site, custom: true }), '');
});

test('cards expose their tier and personal links carry none', () => {
  const site = nav.sites.find((entry) => entry.id === 'poe2db');
  const card = renderCardHtml(site, false);
  assert.match(card, /<article class="website-card" data-site-id="poe2db" data-tier="editor"/);
  assert.match(card, /站长推荐/);
  const custom = renderCardHtml(
    {
      id: 'custom:x',
      title: '我的',
      url: 'https://example.com',
      description: '',
      language: 'en',
      category: '我的网站',
      mark: '我',
      custom: true,
    },
    false,
  );
  assert.doesNotMatch(custom, /site-tier|tier-hint/);
});

test('schema drops the retired rating levels and keeps only the note', () => {
  const base = nav.sites[0];
  // Old CMS drafts may still carry the retired levels; they load and are dropped.
  const old = { note: '依据', fit: 5, reliability: 4, ease: 6 };
  assert.deepEqual(validateNavigationSite({ ...base, rating: old }).rating, { note: '依据' });
  assert.equal(validateNavigationSite({ ...base, rating: { note: '依据', other: 1 } }), null);
  assert.equal(validateNavigationSite({ ...base, rating: { note: ' ' } }), null);
  assert.deepEqual(validateNavigationSite({ ...base, rating: { note: '依据' } }).rating, {
    note: '依据',
  });
  assert.ok(validateNavigationSite({ ...base, rating: undefined }));
  for (const site of nav.sites) {
    if (site.rating) assert.deepEqual(Object.keys(site.rating), ['note'], site.id);
    assert.ok(!('artwork' in site), site.id);
  }
  // Old D1 exports and drafts with the retired artwork field still load; it is dropped.
  assert.ok(!('artwork' in validateNavigationSite({ ...base, artwork: 'trade' })));
});

test('CMS edits the tier as a select and no longer shows or edits the ten-point score', () => {
  const yml = readFileSync(new URL('../public/admin/config.yml', import.meta.url), 'utf8');
  const field = yml.match(/\n      - label: 推荐档位[^\n]*\n((?:        [^\n]*\n)+)/);
  assert.ok(field, 'tier field present');
  assert.match(field[1], /name: tier\n/);
  assert.match(field[1], /widget: select\n/);
  assert.match(field[1], /default: good\n/);
  const options = [...field[1].matchAll(/\{ label: ([^,]+), value: (\w+) \}/g)].map((m) => [
    m[1],
    m[2],
  ]);
  assert.deepEqual(
    options,
    siteTiers.map((tier) => [tierLabels[tier], tier]),
  );
  assert.match(yml, /\{ field: tier, label: 推荐档位 \}/);
  assert.doesNotMatch(yml, /cmsScore|十分制|用途匹配度|可信度|便利度/);
  for (const key of ['fit', 'reliability', 'ease', 'artwork']) {
    assert.doesNotMatch(yml, new RegExp(`name: ${key}\\b`));
  }
  const prepare = readFileSync(new URL('../scripts/prepare-cms.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(prepare, /cmsScore|siteRatingScore/);
});
