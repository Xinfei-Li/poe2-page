import { topicGroups, topicGroupFor, type TopicGroup } from './topics.ts';
import { renderRating } from './rating-view.ts';
import { escapeHtml } from './html.ts';
import {
  BADGE_HINTS,
  languageHints,
  languageLabels,
  serverScopeLabels,
  siteTopics,
  topicLabels,
  type CardSize,
  type CatalogSite,
  type Website,
} from './types.ts';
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
  siteDomain,
  defaultFilters,
  badgeFilters,
  type LanguageFilter,
  type BadgeFilter,
  type ScopeFilter,
  type TopicFilter,
} from './filters.ts';

function renderCardHtml(site: Website, isFavorite: boolean): string {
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
    ? `<span class="status-badge proxy-badge badge-tip" role="img" tabindex="0" data-tooltip="${BADGE_HINTS.proxy}" aria-label="${BADGE_HINTS.proxy}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M21.5 2.5 10.2 13.8"></path><path d="M21.5 2.5 14.6 21.5l-4.4-7.7-7.7-4.4 19-6.9Z"></path></svg></span>`
    : '';
  const downloadHtml = site.requiresDownload
    ? `<span class="status-badge download-badge badge-tip" role="img" tabindex="0" data-tooltip="${BADGE_HINTS.download}" aria-label="${BADGE_HINTS.download}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"></path><path d="m7.5 10.5 4.5 4.5 4.5-4.5"></path><path d="M5 19.5h14"></path></svg></span>`
    : '';
  const paidHtml = site.hasPaidFeatures
    ? `<span class="status-badge paid-badge badge-tip" role="img" tabindex="0" data-tooltip="${BADGE_HINTS.paid}" aria-label="${BADGE_HINTS.paid}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M14.7 9.1c-.4-.9-1.4-1.5-2.7-1.5-1.5 0-2.6.8-2.6 1.9 0 1.2 1.1 1.7 2.6 2 1.6.3 2.8.8 2.8 2.1 0 1.3-1.2 2.1-2.8 2.1-1.4 0-2.5-.6-2.9-1.6"></path><path d="M12 6.2v11.6"></path></svg></span>`
    : '';
  const removeBtn = site.custom
    ? `<button type="button" class="icon-button" data-remove-custom="${escapeHtml(site.id)}" title="删除个人网站" aria-label="删除 ${escapeHtml(site.title)}">✕</button>`
    : '';

  return `<article class="website-card" data-site-id="${escapeHtml(site.id)}"${primaryTopic ? ` data-topic="${escapeHtml(primaryTopic)}"` : ''}${site.needsProxy ? ' data-needs-proxy="true"' : ''}${site.requiresDownload ? ' data-requires-download="true"' : ''}${site.hasPaidFeatures ? ' data-has-paid-features="true"' : ''}${statusBadgeCount > 0 ? ` data-badge-count="${statusBadgeCount}"` : ''}>
  <a class="website-link" href="${escapeHtml(site.url)}" target="_blank" rel="noopener noreferrer">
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
  <div class="card-footer">${renderRating(site.rating)}
  <span class="card-badges">${proxyHtml}${downloadHtml}${paidHtml}<span class="language-badge badge-tip" tabindex="0" data-tooltip="${escapeHtml(langHint)}" aria-label="${escapeHtml(langHint)}">${escapeHtml(langLabel)}</span></span></div>
  <div class="website-actions">
    ${removeBtn}
    <button type="button" class="icon-button favorite-button${isFavorite ? ' is-favorite' : ''}" data-toggle-fav="${escapeHtml(site.id)}" aria-pressed="${isFavorite ? 'true' : 'false'}" title="${isFavorite ? '取消收藏' : '加入收藏'}" aria-label="${isFavorite ? '取消收藏' : '收藏'} ${escapeHtml(site.title)}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <polygon points="12 2.5 14.9 8.6 21.6 9.5 16.7 14.1 17.9 20.8 12 17.5 6.1 20.8 7.3 14.1 2.4 9.5 9.1 8.6 12 2.5"></polygon>
      </svg>
    </button>
  </div>
</article>`;
}

export function initHomeApp(): void {
  const catalogEl = document.getElementById('poe2-catalog-data');
  const rootEl = document.getElementById('poe2-app-root');
  if (!catalogEl || !rootEl) return;

  const catalog: CatalogSite[] = JSON.parse(catalogEl.textContent || '[]');
  const dailyPicksLabel = catalogEl.dataset.dailyPicksLabel || undefined;

  let storageError = '';
  let prefs: NavigationPreferences = emptyPreferences();
  try {
    prefs = readPreferences(window.localStorage.getItem(STORAGE_KEY));
  } catch (err) {
    storageError = err instanceof Error ? err.message : '浏览器本地存档无法读取。';
    prefs = emptyPreferences();
  }

  const filters = { ...defaultFilters };

  const initialTopic = new URLSearchParams(location.search).get('topic');
  if (siteTopics.some((topic) => topic === initialTopic)) {
    const topic = siteTopics.find((topic) => topic === initialTopic)!;
    filters.group = topicGroupFor(topic) ?? 'all';
    filters.topic = topicGroups.some((group) => group.topics.some((child) => child === topic))
      ? topic
      : 'all';
  }

  function syncTopicLink() {
    const url = new URL(location.href);
    if (!url.searchParams.has('topic')) return;
    url.searchParams.delete('topic');
    history.replaceState(history.state, '', url);
  }

  let sortByRating = false;
  document.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((button) =>
    button.addEventListener('click', () => {
      sortByRating = button.dataset.sort === 'rating';
      document
        .querySelectorAll<HTMLButtonElement>('[data-sort]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      renderDirectory();
    }),
  );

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

    const selectedBadges = badgeFilters.flatMap(({ key, yes, no }) =>
      filters[key] === 'any' ? [] : [filters[key] === 'yes' ? yes : no],
    );
    const badgeSummary = document.getElementById('badge-summary');
    if (badgeSummary) badgeSummary.textContent = selectedBadges.join(' · ');
    const hasActiveFilter =
      selectedBadges.length > 0 ||
      filters.language !== 'any' ||
      filters.scope !== 'all' ||
      filters.group !== 'all' ||
      filters.topic !== 'all' ||
      filters.search.trim().length > 0;
    const sections = buildDirectorySections(catalog, prefs.websites, prefs.favorites, {
      sortByRating,
      groupDefault: !hasActiveFilter,
      dailyPicksLabel,
    });
    const panel = document.getElementById('directory-panel');
    if (!panel) return;

    const allPublic = sections.flatMap((s) => s.sites);
    const eligible = allPublic.filter((site) =>
      matchesWebsite(site, { ...filters, group: 'all', topic: 'all' }),
    );
    const activeGroup = topicGroups.find((group) => group.key === filters.group);
    document.querySelector('#btn-toggle-topics span')!.textContent =
      filters.topic !== 'all' ? topicLabels[filters.topic] : (activeGroup?.label ?? '按用途筛选');
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-group-filter]')) {
      button.setAttribute('aria-pressed', String(button.dataset.groupFilter === filters.group));
    }
    for (const group of topicGroups) {
      const count = eligible.filter((site) =>
        site.topics?.some((topic) => topicGroupFor(topic) === group.key),
      ).length;
      document.querySelector(`[data-group-count="${group.key}"]`)!.textContent = String(count);
      const row = document.querySelector<HTMLElement>(`[data-subtopics="${group.key}"]`)!;
      row.hidden = group.key !== filters.group;
      if (row.hidden) continue;
      for (const button of row.querySelectorAll<HTMLButtonElement>('[data-topic-filter]')) {
        const topic = button.dataset.topicFilter as TopicFilter;
        button.setAttribute('aria-pressed', String(filters.topic === topic));
        if (topic === 'all') continue;
        const childCount = eligible.filter((site) => site.topics?.includes(topic)).length;
        button.hidden = childCount === 0 && topic !== filters.topic;
        button.querySelector('span')!.textContent = String(childCount);
      }
    }

    let totalMatched = 0;

    panel.innerHTML = sections
      .map((sec) => {
        const matched = sec.sites.filter((s) => matchesWebsite(s, filters));
        totalMatched += matched.length;
        const bodyHtml = matched.length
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

    const feedbackEl = document.getElementById('filter-feedback');
    const summaryEl = document.getElementById('filter-summary');
    if (feedbackEl && summaryEl) {
      feedbackEl.hidden = !hasActiveFilter;
      summaryEl.textContent = `当前匹配 ${totalMatched} 个网站`;
    }
  }

  // Event delegation for favorites & custom site deletion
  document.getElementById('directory-panel')?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const ratingButton = target.closest<HTMLButtonElement>('.site-rating');
    if (ratingButton) {
      ratingButton.focus({ preventScroll: true });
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

  // Search & filter controls
  const searchInput = document.getElementById('site-search-input') as HTMLInputElement | null;
  searchInput?.addEventListener('input', () => {
    filters.search = searchInput.value;
    renderDirectory();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-scope-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filters.scope = (btn.dataset.scopeFilter ?? 'all') as ScopeFilter;
      document.querySelectorAll<HTMLButtonElement>('[data-scope-filter]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderDirectory();
    });
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-group-filter]')) {
    button.addEventListener('click', () => {
      filters.group = button.dataset.groupFilter as TopicGroup | 'all';
      filters.topic = 'all';
      syncTopicLink();
      renderDirectory();
    });
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-topic-filter]')) {
    button.addEventListener('click', () => {
      filters.topic = button.dataset.topicFilter as TopicFilter;
      syncTopicLink();
      renderDirectory();
    });
  }

  const languageSelect = document.querySelector<HTMLSelectElement>('#filter-language')!;
  languageSelect.addEventListener('change', () => {
    filters.language = languageSelect.value as LanguageFilter;
    renderDirectory();
  });
  const badgeSelects = badgeFilters.map(({ key }) => {
    const select = document.querySelector<HTMLSelectElement>(`#filter-${key}`)!;
    select.addEventListener('change', () => {
      filters[key] = select.value as BadgeFilter;
      renderDirectory();
    });
    return select;
  });
  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    Object.assign(filters, defaultFilters);
    syncTopicLink();
    languageSelect.value = 'any';
    for (const select of badgeSelects) select.value = 'any';
    if (searchInput) searchInput.value = '';
    document.querySelectorAll<HTMLButtonElement>('[data-scope-filter]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.scopeFilter === 'all' ? 'true' : 'false');
    });
    document.querySelectorAll<HTMLButtonElement>('[data-topic-filter]').forEach((b) => {
      b.setAttribute('aria-pressed', b.dataset.topicFilter === 'all' ? 'true' : 'false');
    });
    renderDirectory();
  });

  // Mobile topic filter toggle
  const topicRow = document.getElementById('filter-topic-row');
  document.getElementById('btn-toggle-topics')?.addEventListener('click', (e) => {
    if (!topicRow) return;
    const expanded = topicRow.dataset.expanded === 'true';
    topicRow.dataset.expanded = expanded ? 'false' : 'true';
    (e.currentTarget as HTMLButtonElement).setAttribute(
      'aria-expanded',
      expanded ? 'false' : 'true',
    );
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
}

initHomeApp();
