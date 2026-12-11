import { topicGroups, topicGroupFor, type SiteTopic, type TopicGroup } from './topics.ts';
import type { Website } from './types.ts';

export { topicGroups };
export const DEFAULT_PURPOSE_LIMIT = 6;

export function isPrimaryPurpose(value: unknown): value is TopicGroup {
  return topicGroups.some((group) => group.key === value);
}

// Purpose ids used before the six-group split (2026-12). Stored entries, open
// CMS drafts and old links may still carry them; they resolve to a current
// group instead of failing validation.
export const legacyPrimaryPurposes = ['checking', 'utilities'] as const;
export type LegacyPrimaryPurpose = (typeof legacyPrimaryPurposes)[number];
const checkingSuccessors: readonly TopicGroup[] = ['trade', 'filters', 'crafting'];

export function isLegacyPrimaryPurpose(value: unknown): value is LegacyPrimaryPurpose {
  return legacyPrimaryPurposes.some((key) => key === value);
}

// Map an old purpose id to its successor. 「查价与过滤」 split three ways, so the
// site's first tag inside those successors decides; 「其他工具」 became 「做装与工具」.
export function migratePrimaryPurpose(
  value: unknown,
  topics: readonly SiteTopic[] = [],
): TopicGroup | undefined {
  if (isPrimaryPurpose(value)) return value;
  if (value === 'utilities') return 'crafting';
  if (value === 'checking') {
    return (
      topics
        .map(topicGroupFor)
        .find((group): group is TopicGroup => !!group && checkingSuccessors.includes(group)) ??
      'trade'
    );
  }
  return undefined;
}

// Preserve the old tag order: the first recognized tag supplies the primary
// purpose. Untagged entries use crafting & tools until an editor chooses one.
export function primaryPurposeFor(site: {
  primaryPurpose?: unknown;
  topics?: readonly SiteTopic[];
}): TopicGroup {
  return (
    migratePrimaryPurpose(site.primaryPurpose, site.topics) ??
    site.topics?.map(topicGroupFor).find((group) => group !== undefined) ??
    'crafting'
  );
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
