export const serverScopes = ['global', 'china', 'universal', 'unknown'] as const;
export type ServerScope = (typeof serverScopes)[number];
export const serverScopeLabels: Record<ServerScope, string> = {
  global: '国际服',
  china: '国服',
  universal: '通用',
  unknown: '待核实',
};

export const siteTopics = [
  'campaign',
  'builds',
  'database',
  'documents',
  'economy',
  'filters',
  'hideout',
  'community',
  'official',
  'tools',
  'cosmetics',
] as const;
export type SiteTopic = (typeof siteTopics)[number];
export const topicLabels: Record<SiteTopic, string> = {
  campaign: '剧情攻略',
  builds: 'BD 配装',
  database: '资料查询',
  documents: '攻略文档',
  economy: '交易物价',
  filters: '物品过滤',
  hideout: '藏身处',
  community: '论坛社区',
  official: '官方资讯',
  tools: '实用工具',
  cosmetics: '外观折扣',
};

export interface SiteTaxonomy {
  serverScope?: ServerScope;
  topics?: SiteTopic[];
}

export function isServerScope(value: unknown): value is ServerScope {
  return serverScopes.some((scope) => scope === value);
}

export function isSiteTopic(value: unknown): value is SiteTopic {
  return siteTopics.some((topic) => topic === value);
}
