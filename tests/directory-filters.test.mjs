import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesWebsite } from '../apps/home/src/lib/directory-filters.ts';

const card = (id, serverScope, extra = {}) => ({
  id,
  title: `Atlas ${id}`,
  url: `https://example.test/${id}`,
  description: '地图规划与装备查询',
  language: 'zh-Hans',
  category: '导航',
  mark: 'A',
  serverScope,
  topics: ['tools'],
  ...extra,
});
const filters = (extra = {}) => ({ scope: 'all', topic: 'all', search: '', ...extra });

test('regional filtering includes universal sites while the universal filter stays exclusive', () => {
  const sites = [
    card('global', 'global'),
    card('china', 'china'),
    card('shared', 'universal'),
    card('unknown', 'unknown'),
    card('legacy', undefined),
  ];
  const selected = (scope) =>
    sites.filter((site) => matchesWebsite(site, filters({ scope }))).map((site) => site.id);
  assert.deepEqual(selected('global'), ['global', 'shared']);
  assert.deepEqual(selected('china'), ['china', 'shared']);
  assert.deepEqual(selected('universal'), ['shared']);
  assert.deepEqual(selected('all'), ['global', 'china', 'shared', 'unknown', 'legacy']);
});

test('scope, topic and every search word intersect without mutating the directory or reordering matches', () => {
  const sites = [
    card('first', 'global', { topics: ['builds', 'tools'], authorLabel: 'Ada' }),
    card('second', 'universal', { topics: ['builds', 'database'], authorLabel: 'Ada' }),
    card('third', 'china', { topics: ['builds'], authorLabel: 'Ada' }),
    card('fourth', 'global', { topics: ['database'], authorLabel: 'Ada' }),
    card('fifth', 'global', { topics: ['builds'], authorLabel: 'Other' }),
  ];
  const before = structuredClone(sites);
  const result = sites.filter((site) =>
    matchesWebsite(
      site,
      filters({ scope: 'global', topic: 'builds', search: '  ATLAS\tAda\n配装  ' }),
    ),
  );
  assert.deepEqual(
    result.map((site) => site.id),
    ['first', 'second'],
  );
  assert.deepEqual(sites, before);
  assert.equal(matchesWebsite(sites[0], filters({ search: 'atlas missing' })), false);
  assert.equal(matchesWebsite(sites[0], filters({ search: '\t\n ' })), true);
});

test('multiple purposes each match and searchable metadata crosses titles, descriptions, URLs, authors and localized labels', () => {
  const site = card('guide', 'universal', {
    authorLabel: '攻略作者 Ada',
    category: '攻略导航',
    features: ['赛季更新', '新手清单'],
    topics: ['campaign', 'builds', 'community'],
  });
  for (const topic of ['campaign', 'builds', 'community'])
    assert.equal(matchesWebsite(site, filters({ topic })), true);
  assert.equal(matchesWebsite(site, filters({ topic: 'economy' })), false);
  assert.equal(
    matchesWebsite(
      site,
      filters({ search: 'atlas 地图 example.test Ada 赛季 剧情 配装 社区 通用 攻略导航' }),
    ),
    true,
  );
  assert.equal(matchesWebsite(site, filters({ search: 'atlas 交易物价' })), false);
});

test('unknown scope is independent of site language and unclassified personal cards remain visible in all sites', () => {
  for (const language of ['zh-Hans', 'zh-Hant', 'en', 'all']) {
    const unknown = card('unclassified', 'unknown', { language, topics: [] });
    const legacy = card('personal', undefined, { language, topics: undefined, custom: true });
    for (const site of [unknown, legacy]) {
      assert.equal(matchesWebsite(site, filters()), true);
      assert.equal(matchesWebsite(site, filters({ search: '待核实' })), true);
      for (const scope of ['global', 'china', 'universal'])
        assert.equal(matchesWebsite(site, filters({ scope })), false);
      assert.equal(matchesWebsite(site, filters({ topic: 'tools' })), false);
    }
    assert.equal(
      matchesWebsite(card('china', 'china', { language }), filters({ scope: 'china' })),
      true,
    );
    assert.equal(
      matchesWebsite(card('global', 'global', { language }), filters({ scope: 'china' })),
      false,
    );
  }
});
