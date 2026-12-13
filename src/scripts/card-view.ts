import {
  BADGE_HINTS,
  languageHints,
  languageLabels,
  serverScopeLabels,
  topicLabels,
  type Website,
} from './types.ts';
import { siteDomain } from './filters.ts';
import { escapeHtml } from './html.ts';
import { renderTier } from './rating-view.ts';
import { tierFor } from './tiers.ts';
import { renderNewSiteBadge } from './site-dates.ts';
import { isBanRiskSite } from './ban-risk.ts';

export function renderCardHtml(site: Website, isFavorite: boolean): string {
  const banRisk = isBanRiskSite(site);
  const linkRel = banRisk ? 'nofollow noopener noreferrer' : 'noopener noreferrer';
  const primaryTopic = site.topics?.[0] ?? '';
  const langLabel = languageLabels[site.language] ?? site.language;
  const langHint = languageHints[site.language] ?? `支持语言：${langLabel}`;
  const scope = site.serverScope ?? 'unknown';
  const scopeLabel = serverScopeLabels[scope];
  const topicsHtml = (site.topics ?? [])
    .slice(0, 3)
    .map((t) => `<span>${escapeHtml(topicLabels[t])}</span>`)
    .join('');
  const featuresHtml = (site.features ?? []).length
    ? `<ul class="website-features">${(site.features ?? [])
        .map((f) => `<li>${escapeHtml(f)}</li>`)
        .join('')}</ul>`
    : '';
  const authorHtml = site.authorLabel
    ? `<span class="website-author">${escapeHtml(site.authorLabel)}</span>`
    : '';
  const statusBadgeCount =
    Number(Boolean(site.needsProxy)) +
    Number(Boolean(site.requiresDownload)) +
    Number(Boolean(site.hasPaidFeatures));
  const proxyHtml = site.needsProxy
    ? `<span class="status-badge proxy-badge badge-tip" role="img" data-tooltip="${BADGE_HINTS.proxy}" aria-label="${BADGE_HINTS.proxy}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M21.5 2.5 10.2 13.8"></path><path d="M21.5 2.5 14.6 21.5l-4.4-7.7-7.7-4.4 19-6.9Z"></path></svg></span>`
    : '';
  const downloadHtml = site.requiresDownload
    ? `<span class="status-badge download-badge badge-tip" role="img" data-tooltip="${BADGE_HINTS.download}" aria-label="${BADGE_HINTS.download}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"></path><path d="m7.5 10.5 4.5 4.5 4.5-4.5"></path><path d="M5 19.5h14"></path></svg></span>`
    : '';
  const paidHtml = site.hasPaidFeatures
    ? `<span class="status-badge paid-badge badge-tip" role="img" data-tooltip="${BADGE_HINTS.paid}" aria-label="${BADGE_HINTS.paid}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M14.7 9.1c-.4-.9-1.4-1.5-2.7-1.5-1.5 0-2.6.8-2.6 1.9 0 1.2 1.1 1.7 2.6 2 1.6.3 2.8.8 2.8 2.1 0 1.3-1.2 2.1-2.8 2.1-1.4 0-2.5-.6-2.9-1.6"></path><path d="M12 6.2v11.6"></path></svg></span>`
    : '';
  const removeBtn = site.custom
    ? `<button type="button" class="icon-button" data-remove-custom="${escapeHtml(site.id)}" title="删除个人网站" aria-label="删除 ${escapeHtml(site.title)}">✕</button>`
    : '';

  return `<article class="website-card" data-site-id="${escapeHtml(site.id)}"${banRisk ? ' data-ban-risk="true"' : ` data-tier="${tierFor(site)}"`}${primaryTopic ? ` data-topic="${escapeHtml(primaryTopic)}"` : ''}${site.needsProxy ? ' data-needs-proxy="true"' : ''}${site.requiresDownload ? ' data-requires-download="true"' : ''}${site.hasPaidFeatures ? ' data-has-paid-features="true"' : ''}${statusBadgeCount > 0 ? ` data-badge-count="${statusBadgeCount}"` : ''}>
  <a class="website-link" href="${escapeHtml(site.url)}" target="_blank" rel="${linkRel}">
    <span class="website-mark" aria-hidden="true">${escapeHtml(site.mark)}</span>
    <span class="website-copy">
      <h3>${escapeHtml(site.title)}</h3>
      ${site.description ? `<p class="website-description">${escapeHtml(site.description)}</p>` : ''}
      ${authorHtml}
      <span class="website-domain">${escapeHtml(siteDomain(site.url))}</span>
      <span class="website-taxonomy">
        <span class="website-scope">${escapeHtml(scopeLabel)}</span>
        ${topicsHtml}
      </span>
      ${featuresHtml}
    </span>
  </a>
  <a class="card-footer" href="${escapeHtml(site.url)}" target="_blank" rel="${linkRel}"><span class="sr-only">访问 ${escapeHtml(site.title)}：</span>${renderTier(site)}
  <span class="card-badges">${proxyHtml}${downloadHtml}${paidHtml}<span class="language-badge badge-tip" role="img" data-tooltip="${escapeHtml(langHint)}" aria-label="${escapeHtml(langHint)}">${escapeHtml(langLabel)}</span></span></a>
  <div class="website-actions">
    ${removeBtn}
    ${renderNewSiteBadge(site.addedAt, new Date())}
    <button type="button" class="icon-button favorite-button${isFavorite ? ' is-favorite' : ''}" data-toggle-fav="${escapeHtml(site.id)}" aria-pressed="${isFavorite ? 'true' : 'false'}" title="${isFavorite ? '取消收藏' : '加入收藏'}" aria-label="${isFavorite ? '取消收藏' : '收藏'} ${escapeHtml(site.title)}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <polygon points="12 2.5 14.9 8.6 21.6 9.5 16.7 14.1 17.9 20.8 12 17.5 6.1 20.8 7.3 14.1 2.4 9.5 9.1 8.6 12 2.5"></polygon>
      </svg>
    </button>
  </div>
</article>`;
}
