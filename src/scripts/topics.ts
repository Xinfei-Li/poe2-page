export const siteTopics = [
  'price-check',
  'market',
  'currency',
  'pob',
  'build-ref',
  'passives',
  'filter-preset',
  'filter-editor',
  'crafting',
  'regex',
  'toolbox',
  'planning',
  'cosmetics',
  'campaign',
  'mechanics',
  'database',
  'official',
  'community',
  'rmt',
  'multibox',
  'client-mod',
] as const;
export type SiteTopic = (typeof siteTopics)[number];
export const topicLabels: Record<SiteTopic, string> = {
  'price-check': '查价器',
  market: '市集交易',
  currency: '通货行情',
  pob: 'PoB 模拟',
  'build-ref': 'BD 参考',
  passives: '天赋规划',
  'filter-preset': '现成规则',
  'filter-editor': '在线定制',
  crafting: '做装模拟',
  regex: '正则搜索',
  toolbox: '综合工具',
  planning: '玩法规划',
  cosmetics: '外观与折扣',
  campaign: '剧情开荒',
  mechanics: '机制攻略',
  database: '数据库速查',
  official: '官方资讯',
  community: '玩家社区',
  rmt: '现实货币交易',
  multibox: '多开',
  'client-mod': '客户端修改',
};
export const topicGroups = [
  { key: 'trade', label: '交易与查价', topics: ['price-check', 'market', 'currency'] },
  { key: 'character', label: '角色构筑', topics: ['pob', 'build-ref', 'passives'] },
  { key: 'filters', label: '过滤器', topics: ['filter-preset', 'filter-editor'] },
  {
    key: 'crafting',
    label: '做装与工具',
    topics: ['crafting', 'regex', 'toolbox', 'planning', 'cosmetics'],
  },
  { key: 'guides', label: '攻略资料', topics: ['campaign', 'mechanics', 'database'] },
  { key: 'news', label: '资讯社区', topics: ['official', 'community'] },
  { key: 'ban-risk', label: '封号风险', topics: ['rmt', 'client-mod', 'multibox'] },
] as const satisfies readonly { key: string; label: string; topics: readonly SiteTopic[] }[];
export type TopicGroup = (typeof topicGroups)[number]['key'];

export function isSiteTopic(value: unknown): value is SiteTopic {
  return siteTopics.some((topic) => topic === value);
}

// Topic ids retired by the 2026-12 topic redo. Personal archives, open CMS drafts,
// D1 overrides and old `?topic=` links can still carry them; they resolve to their
// successor instead of failing validation.
export const legacyTopicAliases = {
  builds: 'build-ref',
  filters: 'filter-preset',
  exchange: 'currency',
  trends: 'currency',
  hideout: 'cosmetics',
  economy: 'currency',
  documents: 'mechanics',
  tools: 'toolbox',
} as const satisfies Record<string, SiteTopic>;
export type LegacyTopic = keyof typeof legacyTopicAliases;
// These old ids stood for a whole group rather than one of its new children, so an
// old link selects the whole group instead of guessing one child.
const broadLegacyTopics: readonly LegacyTopic[] = [
  'builds',
  'filters',
  'economy',
  'documents',
  'tools',
];

export function isLegacyTopic(value: unknown): value is LegacyTopic {
  return typeof value === 'string' && Object.hasOwn(legacyTopicAliases, value);
}

/** Current id for a current or retired topic id; undefined for anything else. */
export function migrateTopic(value: unknown): SiteTopic | undefined {
  if (isSiteTopic(value)) return value;
  return isLegacyTopic(value) ? legacyTopicAliases[value] : undefined;
}

/**
 * Map stored topic lists to current ids, keeping order and dropping duplicates that
 * merges create (exchange + trends → currency). Returns undefined when any entry is
 * neither a current nor a retired id, so callers keep rejecting invalid data.
 */
export function migrateTopics(values: readonly unknown[]): SiteTopic[] | undefined {
  const topics = values.map(migrateTopic);
  if (topics.some((topic) => topic === undefined)) return undefined;
  return [...new Set(topics as SiteTopic[])];
}

export function topicGroupFor(topic: unknown): TopicGroup | undefined {
  const current = migrateTopic(topic);
  return current && topicGroups.find((group) => group.topics.some((item) => item === current))?.key;
}

/** Resolve a `?topic=` link value to the group and child filter it should select. */
export function topicLinkTarget(
  value: unknown,
): { group: TopicGroup; topic: SiteTopic | 'all' } | undefined {
  const topic = migrateTopic(value);
  const group = topicGroupFor(topic);
  if (!topic || !group) return undefined;
  const broad = broadLegacyTopics.some((legacy) => legacy === value);
  return { group, topic: broad ? 'all' : topic };
}
