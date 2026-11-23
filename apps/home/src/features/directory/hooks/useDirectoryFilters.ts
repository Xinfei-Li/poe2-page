import { useState } from 'react';
import { siteTopics } from '../../../../shared/navigation-taxonomy.ts';
import type { Website } from '../../../types/navigation.ts';
import {
  isUnclassifiedPersonalSite,
  matchesWebsite,
  type ScopeFilter,
  type TopicFilter,
} from '../lib/directory-filters';

export function useDirectoryFilters(sites: Website[]) {
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [topic, setTopic] = useState<TopicFilter>('all');
  const matches = (site: Website) => matchesWebsite(site, { search, scope, topic });
  const counts = Object.fromEntries(
    (['all', ...siteTopics] as const).map((value) => [
      value,
      sites.filter((site) => matchesWebsite(site, { search, scope, topic: value })).length,
    ]),
  ) as Record<TopicFilter, number>;
  return {
    search,
    setSearch,
    scope,
    setScope,
    topic,
    setTopic,
    matches,
    counts,
    count: sites.filter(matches).length,
    unclassifiedCount: sites.filter(
      (site) => matches(site) && isUnclassifiedPersonalSite(site, { search, scope, topic }),
    ).length,
    active: Boolean(search.trim()) || scope !== 'all' || topic !== 'all',
    reset: () => {
      setSearch('');
      setScope('all');
      setTopic('all');
    },
  };
}
