export const siteTopics = [
  'price-check',
  'filters',
  'regex',
  'market',
  'exchange',
  'trends',
  'cosmetics',
  'builds',
  'passives',
  'crafting',
  'campaign',
  'mechanics',
  'database',
  'hideout',
  'planning',
  'toolbox',
  'official',
  'community',
  'economy',
  'documents',
  'tools',
] as const;
export type SiteTopic = (typeof siteTopics)[number];
export const topicLabels: Record<SiteTopic, string> = {
  'price-check': '查价器',
  filters: '拾取过滤',
  regex: '正则搜索',
  market: '市集交易',
  exchange: '通货汇率',
  trends: '价格走势',
  cosmetics: '商城折扣',
  builds: 'BD 配装',
  passives: '天赋规划',
  crafting: '做装模拟',
  campaign: '剧情开荒',
  mechanics: '机制攻略',
  database: '数据库/速查',
  hideout: '藏身处',
  planning: '玩法规划',
  toolbox: '综合工具',
  official: '官方资讯',
  community: '玩家社区',
  economy: '交易物价',
  documents: '攻略文档',
  tools: '实用工具',
};
export const topicGroups = [
  { key: 'trade', label: '交易与查价', topics: ['market', 'price-check', 'exchange', 'trends'] },
  { key: 'character', label: '角色构筑', topics: ['builds', 'passives'] },
  { key: 'filters', label: '过滤器', topics: ['filters'] },
  {
    key: 'crafting',
    label: '做装与工具',
    topics: ['crafting', 'regex', 'toolbox', 'hideout', 'planning', 'cosmetics'],
  },
  { key: 'guides', label: '攻略资料', topics: ['campaign', 'mechanics', 'database'] },
  { key: 'news', label: '资讯社区', topics: ['official', 'community'] },
] as const satisfies readonly { key: string; label: string; topics: readonly SiteTopic[] }[];
export type TopicGroup = (typeof topicGroups)[number]['key'];
// Older CMS entries and personal archives can still contain broad topics.
const legacyGroups: Partial<Record<SiteTopic, TopicGroup>> = {
  economy: 'trade',
  documents: 'guides',
  tools: 'crafting',
};
export function topicGroupFor(topic: SiteTopic): TopicGroup | undefined {
  return (
    legacyGroups[topic] ??
    topicGroups.find((group) => group.topics.some((item) => item === topic))?.key
  );
}
