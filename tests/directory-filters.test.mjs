import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isUnclassifiedPersonalSite,
  matchesWebsite,
} from '../apps/home/src/features/directory/lib/directory-filters.ts';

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
        assert.equal(matchesWebsite(site, filters({ scope })), site.custom === true);
      assert.equal(matchesWebsite(site, filters({ topic: 'tools' })), site.custom === true);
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

test('unclassified personal fields remain visible without ignoring known taxonomy or search', () => {
  const legacy = card('legacy', undefined, { custom: true, topics: [] });
  const partial = card('partial', 'china', { custom: true, topics: [] });
  const categorized = card('categorized', 'china', { custom: true, topics: ['tools'] });
  const selection = filters({ scope: 'china', topic: 'economy' });
  assert.equal(matchesWebsite(legacy, selection), true);
  assert.equal(isUnclassifiedPersonalSite(legacy, selection), true);
  assert.equal(matchesWebsite(partial, selection), true);
  assert.equal(matchesWebsite(partial, filters({ scope: 'global', topic: 'economy' })), false);
  assert.equal(matchesWebsite(categorized, selection), false);
  assert.equal(isUnclassifiedPersonalSite(categorized, selection), false);
  assert.equal(matchesWebsite(legacy, { ...selection, search: 'missing-name' }), false);
  assert.equal(matchesWebsite(legacy, { ...selection, search: '未分类' }), true);
  assert.equal(matchesWebsite(categorized, filters({ search: '未分类' })), false);
});

test('guide documents are an explicit purpose, separate from data lookups and online tools', () => {
  const sites = [
    card('guide', 'universal', { topics: ['documents'], authorLabel: '文档作者 Ada' }),
    card('reference', 'global', { topics: ['database'] }),
    card('planner', 'universal', { topics: ['tools'], description: '攻略文档相关在线规划器' }),
    card('combined', 'china', { topics: ['documents', 'database'], authorLabel: '文档作者 Ada' }),
  ];
  const selected = (selection) =>
    sites.filter((site) => matchesWebsite(site, filters(selection))).map((site) => site.id);

  assert.deepEqual(selected({ topic: 'documents' }), ['guide', 'combined']);
  assert.deepEqual(selected({ topic: 'database' }), ['reference', 'combined']);
  assert.deepEqual(selected({ topic: 'tools' }), ['planner']);
  assert.deepEqual(selected({ scope: 'global', topic: 'documents', search: 'Ada 攻略文档' }), [
    'guide',
  ]);
  assert.deepEqual(selected({ topic: 'documents', search: 'another-author' }), []);
});
