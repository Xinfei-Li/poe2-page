import { topicLinkTarget } from './topics.ts';
import { initFilterControls } from './filter-controls.ts';
import { renderCardHtml } from './card-view.ts';
import { purposeSections } from './purposes.ts';
import { isBanRiskSite } from './ban-risk.ts';
import { escapeHtml } from './html.ts';
import type { DirectoryOrder } from './tiers.ts';
import { fitCards, watchCardFit } from './card-fit.ts';
import { watchNewSiteBadges } from './site-dates.ts';
import { type CardSize, type CatalogSite } from './types.ts';
import {
  STORAGE_KEY,
  emptyPreferences,
  persistPreferences,
  readPreferences,
  type NavigationPreferences,
} from './preferences.ts';
import {
  buildDirectorySections,
  matchesWebsite,
  defaultFilters,
  activeFilters,
} from './filters.ts';

export function initHomeApp(): void {
  const catalogEl = document.getElementById('poe2-catalog-data');
  const rootEl = document.getElementById('poe2-app-root');
  if (!catalogEl || !rootEl) return;

  const catalog: CatalogSite[] = JSON.parse(catalogEl.textContent || '[]');

  let storageError = '';
  let prefs: NavigationPreferences = emptyPreferences();
  try {
    prefs = readPreferences(window.localStorage.getItem(STORAGE_KEY));
  } catch (err) {
    storageError = err instanceof Error ? err.message : '浏览器本地存档无法读取。';
    prefs = emptyPreferences();
  }

  const filters = { ...defaultFilters };
  const hasBanRiskSites = [...catalog, ...prefs.websites].some(isBanRiskSite);
  const expandedPurposes = new Set<string>();

  // Retired topic ids from old links resolve to their successor (or whole group).
  const initialTopic = topicLinkTarget(new URLSearchParams(location.search).get('topic'));
  if (initialTopic) {
    filters.group = initialTopic.group;
    filters.topic = initialTopic.topic;
  }

  function syncTopicLink() {
    const url = new URL(location.href);
    if (!url.searchParams.has('topic')) return;
    url.searchParams.delete('topic');
    history.replaceState(history.state, '', url);
  }

  let order: DirectoryOrder = 'tier';
  const syncFilterControls = initFilterControls(filters, renderDirectory, syncTopicLink, (next) => {
    order = next;
    renderDirectory();
  });

  function savePrefs(next: NavigationPreferences): void {
    prefs = next;
    try {
      persistPreferences(window.localStorage, next);
    } catch {
      // Ignore storage quota / private mode failures
    }
    renderDirectory();
  }

  function applyCardSize(size: CardSize): void {
    rootEl!.setAttribute('data-card-size', size);
    document.querySelectorAll<HTMLButtonElement>('[data-card-size-btn]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.cardSizeBtn === size ? 'true' : 'false');
    });
  }

  function renderDirectory(): void {
    filters.showBanRisk = hasBanRiskSites && prefs.showBanRisk === true;
    if (!filters.showBanRisk && filters.group === 'ban-risk') {
      filters.group = 'all';
      filters.topic = 'all';
    }
    const riskToggle = document.querySelector<HTMLInputElement>('#show-ban-risk');
    if (riskToggle) riskToggle.checked = filters.showBanRisk;
    const riskSetting = document.getElementById('ban-risk-setting');
    if (riskSetting) riskSetting.hidden = !hasBanRiskSites;
    const riskGroup = document.querySelector<HTMLElement>('[data-group-filter="ban-risk"]');
    if (riskGroup) riskGroup.hidden = !filters.showBanRisk;
    const riskNotice = document.getElementById('ban-risk-notice');
    if (riskNotice)
      riskNotice.hidden = !filters.showBanRisk || prefs.banRiskWarningDismissed === true;
    applyCardSize(prefs.size);

    const noticeEl = document.getElementById('storage-notice');
    if (noticeEl) {
      if (storageError) {
        noticeEl.hidden = false;
        noticeEl.textContent = `${storageError} 后续保存更改时会自动备份旧数据。`;
      } else {
        noticeEl.hidden = true;
      }
    }

    const hasActiveFilter = activeFilters(filters).length > 0;
    const sections = buildDirectorySections(catalog, prefs.websites, prefs.favorites, {
      order,
      groupDefault: !hasActiveFilter,
      showBanRisk: filters.showBanRisk,
    });
    const panel = document.getElementById('directory-panel');
    if (!panel) return;

    const allPublic = sections.flatMap((s) => s.sites);
    const eligible = allPublic.filter((site) =>
      matchesWebsite(site, { ...filters, group: 'all', topic: 'all' }),
    );
    let totalMatched = 0;

    panel.innerHTML = sections
      .map((sec) => {
        const matched = sec.sites.filter((s) => matchesWebsite(s, filters));
        totalMatched += matched.length;
        if (sec.id === 'websites' && !matched.length) return '';
        const grouped =
          sec.id === 'websites' &&
          filters.group === 'all' &&
          filters.topic === 'all' &&
          !filters.search.trim();
        const bodyHtml = grouped
          ? purposeSections(matched, true, expandedPurposes)
              .map(
                (group) => `
          <section class="purpose-group" data-purpose-group="${group.key}" aria-labelledby="purpose-title-${group.key}">
            <div class="purpose-heading"><h3 id="purpose-title-${group.key}">${escapeHtml(group.label)}</h3><span class="section-count">${group.total}</span></div>
            <div class="website-grid" id="purpose-cards-${group.key}">${group.sites.map((site) => renderCardHtml(site, prefs.favorites.includes(site.id))).join('')}</div>
            ${group.collapsible ? `<button type="button" class="purpose-toggle" data-expand-purpose="${group.key}" aria-expanded="${group.expanded}" aria-controls="purpose-cards-${group.key}">${group.expanded ? '收起' : `展开其余 ${group.remaining} 个`}</button>` : '<div class="purpose-divider" aria-hidden="true"></div>'}
          </section>`,
              )
              .join('') +
            (matched.some((site) => site.custom)
              ? `<div class="website-grid">${matched
                  .filter((site) => site.custom)
                  .map((site) => renderCardHtml(site, prefs.favorites.includes(site.id)))
                  .join('')}</div>`
              : '')
          : matched.length
            ? `<div class="website-grid">${matched
                .map((site) => renderCardHtml(site, prefs.favorites.includes(site.id)))
                .join('')}</div>`
            : sec.id === 'favorites' && !hasActiveFilter
              ? `<p class="empty-favorites-hint">${escapeHtml(sec.empty)}</p>`
              : `<div class="empty-directory"><p>${hasActiveFilter ? '当前筛选条件下暂无匹配网站。' : escapeHtml(sec.empty)}</p></div>`;
        const countText = sec.countLabel !== undefined ? sec.countLabel : String(matched.length);

        return `<section class="directory-section${sec.id === 'favorites' && !matched.length ? ' directory-section--empty-favorites' : ''}" id="${sec.id}">
  <div class="section-heading">
    <div>
      <span class="section-number">${sec.number}</span>
      <h2>${escapeHtml(sec.title)}</h2>
      ${countText ? `<span class="section-count">${escapeHtml(countText)}</span>` : ''}
    </div>
    ${sec.hint ? `<p class="section-hint">${escapeHtml(sec.hint)}</p>` : ''}
  </div>
  ${bodyHtml}
</section>`;
      })
      .join('');

    syncFilterControls(eligible, totalMatched, order);
    fitCards(panel);
  }

  document.getElementById('show-ban-risk')?.addEventListener('change', (event) => {
    const showBanRisk = (event.currentTarget as HTMLInputElement).checked;
    if (!showBanRisk && filters.group === 'ban-risk') syncTopicLink();
    savePrefs({ ...prefs, showBanRisk });
  });
  document.getElementById('dismiss-ban-risk-notice')?.addEventListener('click', () => {
    savePrefs({ ...prefs, banRiskWarningDismissed: true });
  });

  // Event delegation for favorites & custom site deletion
  document.getElementById('directory-panel')?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const expand = target.closest<HTMLButtonElement>('[data-expand-purpose]');
    if (expand) {
      const key = expand.dataset.expandPurpose!;
      if (expandedPurposes.has(key)) expandedPurposes.delete(key);
      else expandedPurposes.add(key);
      renderDirectory();
      document
        .querySelector<HTMLButtonElement>(`[data-expand-purpose="${key}"]`)
        ?.focus({ preventScroll: true });
      return;
    }
    const favBtn = target.closest<HTMLButtonElement>('[data-toggle-fav]');
    if (favBtn) {
      const id = favBtn.dataset.toggleFav!;
      const exists = prefs.favorites.includes(id);
      const favorites = exists ? prefs.favorites.filter((x) => x !== id) : [id, ...prefs.favorites];
      savePrefs({ ...prefs, favorites });
      return;
    }
    const delBtn = target.closest<HTMLButtonElement>('[data-remove-custom]');
    if (delBtn) {
      const id = delBtn.dataset.removeCustom!;
      savePrefs({
        ...prefs,
        websites: prefs.websites.filter((w) => w.id !== id),
        favorites: prefs.favorites.filter((x) => x !== id),
      });
    }
  });

  // Card size controls
  document.querySelectorAll<HTMLButtonElement>('[data-card-size-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = btn.dataset.cardSizeBtn as CardSize;
      savePrefs({ ...prefs, size });
    });
  });

  // Dialog open/close helpers
  const contactDialog = document.getElementById('dialog-contact') as HTMLDialogElement | null;

  document.querySelectorAll('[data-open-contact]').forEach((el) => {
    el.addEventListener('click', () => {
      contactDialog?.showModal();
    });
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.closest('dialog')?.close();
    });
  });

  // Copy contact channel text (Email / Douyin ID)
  document.querySelectorAll<HTMLButtonElement>('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const value = btn.dataset.copyText || '';
      const defaultLabel = btn.dataset.copyLabel || btn.textContent || '复制';
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        btn.textContent = '已复制';
        setTimeout(() => {
          btn.textContent = defaultLabel;
        }, 1800);
      } catch {
        btn.textContent = value;
      }
    });
  });

  // Footer inline disclosure dropdowns (privacy & about)
  const footerTriggers = Array.from(
    document.querySelectorAll<HTMLButtonElement>('[data-footer-toggle]'),
  );
  function setFooterPanel(targetId: string | null): void {
    for (const btn of footerTriggers) {
      const panelId = btn.dataset.footerToggle || '';
      const panel = panelId ? document.getElementById(panelId) : null;
      const shouldOpen = targetId !== null && panelId === targetId;
      btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
      if (panel) panel.hidden = !shouldOpen;
    }
  }
  for (const btn of footerTriggers) {
    btn.addEventListener('click', () => {
      const panelId = btn.dataset.footerToggle || '';
      const isOpen = btn.getAttribute('aria-expanded') === 'true';
      setFooterPanel(isOpen ? null : panelId);
    });
  }
  if (window.location.hash === '#about') setFooterPanel('panel-about');
  document.querySelectorAll('a[href="#about"]').forEach((link) => {
    link.addEventListener('click', () => {
      setFooterPanel('panel-about');
    });
  });

  // Cross-tab localStorage sync
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    try {
      prefs = readPreferences(window.localStorage.getItem(STORAGE_KEY));
      storageError = '';
      renderDirectory();
    } catch {
      // Ignore corrupt concurrent writes
    }
  });

  renderDirectory();
  watchCardFit(document.getElementById('directory-panel')!);
  watchNewSiteBadges(document.getElementById('directory-panel')!);
}

initHomeApp();
