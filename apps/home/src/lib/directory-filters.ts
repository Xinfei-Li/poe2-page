import {
  topicLabels,
  serverScopeLabels,
  type ServerScope,
  type SiteTopic,
} from '../../shared/navigation-taxonomy.ts';
import type { Website } from './navigation';

export type ScopeFilter = 'all' | Exclude<ServerScope, 'unknown'>;
export type TopicFilter = 'all' | SiteTopic;
export interface DirectoryFilters {
  search: string;
  scope: ScopeFilter;
  topic: TopicFilter;
}

export function matchesWebsite(site: Website, filters: DirectoryFilters): boolean {
  const scope = site.serverScope ?? 'unknown';
  if (
    filters.scope !== 'all' &&
    scope !== filters.scope &&
    !(['china', 'global'].includes(filters.scope) && scope === 'universal')
  )
    return false;
  if (filters.topic !== 'all' && !site.topics?.includes(filters.topic)) return false;
  const words = filters.search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const text = [
    site.title,
    site.description,
    site.url,
    site.category,
    site.authorLabel ?? '',
    ...(site.features ?? []),
    ...(site.topics ?? []).map((topic) => topicLabels[topic]),
    serverScopeLabels[scope],
  ]
    .join(' ')
    .toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}
