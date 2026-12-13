import { escapeHtml } from './html.ts';
import { BAN_RISK_WARNING, banRiskIcon, isBanRiskSite } from './ban-risk.ts';
import { tierFace, tierFor, tierLabels } from './tiers.ts';
import { languageHints, languageLabels, type Website } from './types.ts';

type TierSite = Pick<
  Website,
  | 'tier'
  | 'rating'
  | 'language'
  | 'hasPaidFeatures'
  | 'requiresDownload'
  | 'needsProxy'
  | 'primaryPurpose'
  | 'topics'
>;

// Objective tags derived only from catalog data; no editorial judgement here.
export function tierTags(site: TierSite): string[] {
  const language =
    languageHints[site.language]?.replace(/^支持语言：/, '') ??
    languageLabels[site.language] ??
    site.language;
  return [
    language,
    site.hasPaidFeatures ? '部分付费' : '免费',
    site.requiresDownload ? '需下载' : '网页',
    ...(site.needsProxy ? ['需梯子'] : []),
  ];
}

export function renderTier(site: TierSite & { custom?: boolean }): string {
  if (isBanRiskSite(site)) {
    return `<span class="site-tier site-ban-risk" role="img" aria-label="封号风险" aria-description="${BAN_RISK_WARNING}">${banRiskIcon()}<span class="tier-label">封号风险</span><span class="tier-hint" role="tooltip"><span class="tier-hint-title">封号风险</span><span class="tier-hint-note">${BAN_RISK_WARNING}</span></span></span>`;
  }
  // Personal links added in this browser carry no editorial tier.
  if (site.custom) return '';
  const tier = tierFor(site);
  const label = tierLabels[tier];
  const note = site.rating?.note?.trim() ?? '';
  const tags = tierTags(site);
  const description = [note, tags.join('、')].filter(Boolean).join('；');
  return `<span class="site-tier" data-tier="${tier}" role="img" aria-label="${escapeHtml(label)}" aria-description="${escapeHtml(description)}">${tierFace(tier)}<span class="tier-label">${escapeHtml(label)}</span><span class="tier-hint" role="tooltip"><span class="tier-hint-title">${escapeHtml(label)}</span>${note ? `<span class="tier-hint-note">${escapeHtml(note)}</span>` : ''}<span class="tier-hint-tags">${tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</span></span></span>`;
}
