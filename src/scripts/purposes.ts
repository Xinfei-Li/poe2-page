import { topicGroups, topicGroupFor, type SiteTopic, type TopicGroup } from './topics.ts';
import type { Website } from './types.ts';

export { topicGroups };
export const DEFAULT_PURPOSE_LIMIT = 6;

export function isPrimaryPurpose(value: unknown): value is TopicGroup {
  return topicGroups.some((group) => group.key === value);
}

// Preserve the old tag order: the first recognized tag supplies the primary
// purpose. Untagged entries use utilities until an editor chooses a purpose.
export function primaryPurposeFor(site: {
  primaryPurpose?: unknown;
  topics?: readonly SiteTopic[];
}): TopicGroup {
  if (isPrimaryPurpose(site.primaryPurpose)) return site.primaryPurpose;
  return site.topics?.map(topicGroupFor).find((group) => group !== undefined) ?? 'utilities';
}

export function purposeSections(
  sites: Website[],
  limited: boolean,
  expanded: ReadonlySet<string> = new Set(),
) {
  return topicGroups.flatMap((group) => {
    const members = sites.filter((site) => !site.custom && primaryPurposeFor(site) === group.key);
    if (!members.length) return [];
    const collapsible = limited && members.length > DEFAULT_PURPOSE_LIMIT;
    const isExpanded = expanded.has(group.key);
    return [
      {
        ...group,
        total: members.length,
        collapsible,
        expanded: isExpanded,
        remaining: members.length - DEFAULT_PURPOSE_LIMIT,
        sites: collapsible && !isExpanded ? members.slice(0, DEFAULT_PURPOSE_LIMIT) : members,
      },
    ];
  });
}
