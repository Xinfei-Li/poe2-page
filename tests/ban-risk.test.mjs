import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import rawNav from '../src/data/catalog.ts';
import { isBanRiskSite, BAN_RISK_WARNING } from '../src/scripts/ban-risk.ts';
import { buildDirectorySections, defaultFilters, matchesWebsite } from '../src/scripts/filters.ts';
import { primaryPurposeFor, purposeSections } from '../src/scripts/purposes.ts';
import { topicGroups } from '../src/scripts/topics.ts';
import { sortByTier } from '../src/scripts/tiers.ts';
import { renderCardHtml } from '../src/scripts/card-view.ts';
import { readPreferences, persistPreferences, STORAGE_KEY } from '../src/scripts/preferences.ts';
import { validateNavigationSite } from '../src/server/navigation-schema.ts';

const safe = { ...rawNav.sites[0], id: 'safe', homeGroup: undefined, tier: 'good' };
const risk = {
  ...safe,
  id: 'risk',
  primaryPurpose: 'ban-risk',
  topics: ['rmt'],
  tier: 'editor',
  homeGroup: 'essential',
};

test('risk classification and schema share three subtopics in the CMS order', () => {
  const group = topicGroups.at(-1);
  assert.equal(group.key, 'ban-risk');
  assert.deepEqual(group.topics, ['rmt', 'client-mod', 'multibox']);
  for (const topic of group.topics) {
    const site = { ...risk, primaryPurpose: undefined, topics: [topic] };
    assert.equal(primaryPurposeFor(site), 'ban-risk');
    assert.equal(isBanRiskSite(site), true);
    const validated = validateNavigationSite(site);
    assert.ok(validated);
    assert.equal('tier' in validated, false);
    assert.equal('homeGroup' in validated, false);
  }
});

test('default visibility excludes risk entries from all sections, favorites and matching', () => {
  const personal = { ...risk, id: 'custom:risk', custom: true };
  for (const options of [{}, { groupDefault: false }, { order: 'editor' }]) {
    const sections = buildDirectorySections(
      [safe, risk],
      [personal],
      [risk.id, personal.id],
      options,
    );
    assert.deepEqual(
      sections.flatMap((section) => section.sites.map((site) => site.id)),
      [safe.id],
    );
    assert.equal(sections.find((section) => section.id === 'favorites').sites.length, 0);
  }
  for (const filters of [
    defaultFilters,
    { ...defaultFilters, search: risk.title },
    { ...defaultFilters, group: 'ban-risk' },
  ]) {
    assert.equal(matchesWebsite(risk, filters), false);
  }
});

test('opting in restores risk favorites and places risk tools in the last purpose without recommendations', () => {
  const tool = { ...risk, id: 'risk-tool', section: 'tools' };
  const sections = buildDirectorySections([risk, safe, tool], [], [risk.id], { showBanRisk: true });
  assert.deepEqual(
    sections.find((section) => section.id === 'favorites').sites.map((site) => site.id),
    [risk.id],
  );
  assert.equal(
    sections.some((section) => section.id === 'essentials'),
    false,
  );
  assert.equal(
    sections.some((section) => section.id === 'tools'),
    false,
  );
  const websites = sections.find((section) => section.id === 'websites').sites;
  assert.deepEqual(
    websites.map((site) => site.id),
    [safe.id, tool.id],
  );
  assert.equal(purposeSections(websites, false).at(-1).key, 'ban-risk');
  assert.equal(
    matchesWebsite(risk, { ...defaultFilters, showBanRisk: true, search: risk.title }),
    true,
  );
  assert.equal(
    matchesWebsite(risk, { ...defaultFilters, showBanRisk: true, tier: 'editor' }),
    false,
  );
  assert.deepEqual(
    sortByTier([tool, risk, safe]).map((site) => site.id),
    [safe.id, tool.id, risk.id],
  );
});

test('risk cards replace editorial tiers and protect every external link', () => {
  const html = renderCardHtml(risk, true);
  assert.match(html, /data-ban-risk="true"/);
  assert.doesNotMatch(html, /data-tier=/);
  assert.doesNotMatch(html, /站长推荐|首选|好用|备选/);
  assert.match(html, /aria-label="封号风险"/);
  assert.match(html, /width="24" height="24"/);
  assert.ok(html.includes(BAN_RISK_WARNING));
  assert.equal((html.match(/rel="nofollow noopener noreferrer"/g) ?? []).length, 2);
  assert.match(html, /is-favorite/);
  assert.doesNotMatch(renderCardHtml(safe, false), /nofollow/);
});

test('v1 archives retain favorites, size and personal sites while saving the opt-in and notice', () => {
  const old = {
    version: 1,
    size: 'small',
    favorites: [risk.id, safe.id],
    websites: [
      {
        id: 'custom:one',
        title: '旧个人网站',
        url: 'https://example.com/',
        description: '',
        language: 'en',
      },
    ],
  };
  const prefs = readPreferences(JSON.stringify(old));
  assert.notEqual(prefs.showBanRisk, true);
  assert.notEqual(prefs.banRiskWarningDismissed, true);
  const data = new Map([[STORAGE_KEY, JSON.stringify(old)]]);
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  persistPreferences(storage, { ...prefs, showBanRisk: true, banRiskWarningDismissed: true });
  const saved = readPreferences(data.get(STORAGE_KEY));
  assert.equal(saved.version, 1);
  assert.equal(saved.size, 'small');
  assert.deepEqual(saved.favorites, old.favorites);
  assert.equal(saved.websites[0].id, 'custom:one');
  assert.equal(saved.showBanRisk, true);
  assert.equal(saved.banRiskWarningDismissed, true);
  persistPreferences(storage, { ...saved, showBanRisk: false });
  assert.notEqual(readPreferences(data.get(STORAGE_KEY)).showBanRisk, true);
  for (const value of ['true', 1, {}, null]) {
    const invalid = readPreferences(
      JSON.stringify({ ...old, showBanRisk: value, banRiskWarningDismissed: value }),
    );
    assert.notEqual(invalid.showBanRisk, true);
    assert.notEqual(invalid.banRiskWarningDismissed, true);
  }
});

test('CMS writes drop a risk tier and essential grouping while preserving other fields and dates', () => {
  let formatter;
  vm.runInNewContext(
    readFileSync(new URL('../public/admin/navigation-format.js', import.meta.url), 'utf8'),
    {
      CMS: {
        registerCustomFormat: (_name, _extension, value) => {
          formatter = value;
        },
      },
      window: { primaryPurposeFor, isBanRiskSite },
    },
  );
  const input = [{ ...risk, addedAt: '2024-12-06' }, safe];
  const saved = JSON.parse(formatter.toFile(formatter.fromFile(JSON.stringify(input))));
  assert.equal('tier' in saved[0], false);
  assert.equal('homeGroup' in saved[0], false);
  assert.equal(saved[0].addedAt, '2024-12-06');
  assert.equal(saved[0].id, risk.id);
  assert.equal(saved[1].tier, safe.tier);
});

test('the approved catalog has four risk sites, keeps the existing patch date and gives new sites dates', () => {
  assert.equal(new Set(rawNav.sites.map((site) => site.id)).size, rawNav.sites.length);
  assert.equal(new Set(rawNav.sites.map((site) => site.position)).size, rawNav.sites.length);
  const sites = rawNav.sites.filter(isBanRiskSite);
  assert.deepEqual(sites.map((site) => site.id).sort(), [
    '7881',
    'dd373',
    'poe2-price-patch',
    'rewasd',
  ]);
  for (const site of sites) {
    assert.equal(site.hidden, false);
    assert.equal('tier' in site, false);
    assert.equal(site.addedAt, site.id === 'poe2-price-patch' ? '2024-12-06' : '2026-12-13');
  }
});
