import { isBanRiskSite } from './ban-risk.ts';
import type { SiteTopic } from './topics.ts';

// Four-level editorial recommendation shown in the card footer. Order is high → low.
export const siteTiers = ['editor', 'first', 'good', 'backup'] as const;
export type SiteTier = (typeof siteTiers)[number];
export const DEFAULT_TIER: SiteTier = 'good';

export const tierLabels: Record<SiteTier, string> = {
  editor: '站长推荐',
  first: '首选',
  good: '好用',
  backup: '备选',
};

export const tierMeanings: Record<SiteTier, string> = {
  editor: '站长自己天天在用、愿意第一个推荐给朋友的网站。',
  first: '同类用途里优先打开的那一个，资料或功能可靠、上手直接。',
  good: '能把事情办好的常用网站，按需要选用。',
  backup: '首选打不开、缺内容或想交叉核对时再用；可能较旧、较窄或入口不便。',
};

export function isSiteTier(value: unknown): value is SiteTier {
  return typeof value === 'string' && (siteTiers as readonly string[]).includes(value);
}

export function tierFor(site: { tier?: unknown }): SiteTier {
  return isSiteTier(site.tier) ? site.tier : DEFAULT_TIER;
}

export function tierRank(site: {
  tier?: unknown;
  primaryPurpose?: unknown;
  topics?: readonly SiteTopic[];
}): number {
  if (isBanRiskSite(site)) return siteTiers.length;
  return siteTiers.indexOf(tierFor(site));
}

export type DirectoryOrder = 'tier' | 'editor';

/** Stable tier order (high → low); ties keep the editor's array order. Personal links go last. */
export function sortByTier<T extends { tier?: unknown; custom?: boolean }>(sites: T[]): T[] {
  return sites
    .map((site, index) => ({ site, index }))
    .sort(
      (a, b) =>
        Number(Boolean(a.site.custom)) - Number(Boolean(b.site.custom)) ||
        (a.site.custom ? 0 : tierRank(a.site) - tierRank(b.site)) ||
        a.index - b.index,
    )
    .map(({ site }) => site);
}

// Line faces drawn on the same 24px grid as the earlier score face: a ring, two
// eyes and a mouth. Each step down flattens the mouth so the order reads at a glance.
const faceFeatures: Record<SiteTier, string> = {
  // Closed happy eyes and an open grin.
  editor:
    '<path d="M7.6 10q1.4-1.8 2.8 0m3.2 0q1.4-1.8 2.8 0"/><path d="M7.2 13.6h9.6q-.6 4.4-4.8 4.4t-4.8-4.4Z"/>',
  // Dot eyes and a wide smile.
  first: '<path d="M8.5 9.2v.6m7-.6v.6M7.2 14q4.8 4.6 9.6 0"/>',
  // Dot eyes and a small smile.
  good: '<path d="M8.5 9.2v.6m7-.6v.6M8.6 15q3.4 2.2 6.8 0"/>',
  // Dot eyes and a flat mouth.
  backup: '<path d="M8.5 9.2v.6m7-.6v.6M8.8 15.6h6.4"/>',
};

export function tierFace(tier: SiteTier): string {
  return `<svg class="tier-face" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/>${faceFeatures[tier]}</svg>`;
}
