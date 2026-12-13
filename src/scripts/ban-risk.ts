import { primaryPurposeFor } from './purposes.ts';
import type { SiteTopic } from './topics.ts';

export const BAN_RISK_WARNING =
  '这些做法违反 GGG 用户协议，可能导致封号、被骗或电脑中毒，本站不推荐使用。';

export function isBanRiskSite(site: {
  primaryPurpose?: unknown;
  topics?: readonly SiteTopic[];
}): boolean {
  return primaryPurposeFor(site) === 'ban-risk';
}

export function banRiskIcon(): string {
  return '<svg class="tier-face ban-risk-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.6a2 2 0 0 1 3.4 0l8 14.1a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z"/><path d="M12 8.5v5.2m0 3.2v.2"/></svg>';
}
