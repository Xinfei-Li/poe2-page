import {
  languageLabels,
  serverScopeLabels,
  siteTopics,
  topicLabels,
  type CardSize,
  type CatalogSite,
  type ServerScope,
  type SiteLanguage,
  type SitePublicConfig,
  type SiteTopic,
  type Website,
} from './types.ts';
import {
  STORAGE_KEY,
  createNavigationBackup,
  emptyPreferences,
  mergeNavigationBackup,
  normalizeWebsite,
  parseNavigationBackup,
  persistPreferences,
  readPreferences,
  type NavigationPreferences,
} from './preferences.ts';
import {
  buildDirectorySections,
  matchesWebsite,
  siteDomain,
  type DirectoryFilters,
  type ScopeFilter,
  type TopicFilter,
} from './filters.ts';
import { submitContact, validateContactDraft } from './contact.ts';

declare global {
  interface Window {
    turnstile?: {
      render(container: HTMLElement, options: Record<string, unknown>): string;
      reset(widgetId?: string): void;
    };
  }
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderCardHtml(site: Website, isFavorite: boolean): string {
  const primaryTopic = site.topics?.[0] ?? '';
  const langLabel = languageLabels[site.language] ?? site.language;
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
  const removeBtn = site.custom
    ? `<button type="button" class="icon-button" data-remove-custom="${escapeHtml(site.id)}" title="删除个人网站" aria-label="删除 ${escapeHtml(site.title)}">✕</button>`
    : '';

  return `<article class="website-card" data-site-id="${escapeHtml(site.id)}"${primaryTopic ? ` data-topic="${escapeHtml(primaryTopic)}"` : ''}>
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
  <span class="language-badge" title="网站语言">${escapeHtml(langLabel)}</span>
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
  const configEl = document.getElementById('poe2-site-config');
  const rootEl = document.getElementById('poe2-app-root');
  if (!catalogEl || !configEl || !rootEl) return;

  const catalog: CatalogSite[] = JSON.parse(catalogEl.textContent || '[]');
  const config: SitePublicConfig = JSON.parse(configEl.textContent || '{}');

  let storageError = '';
  let prefs: NavigationPreferences = emptyPreferences();
  try {
    prefs = readPreferences(window.localStorage.getItem(STORAGE_KEY));
  } catch (err) {
    storageError = err instanceof Error ? err.message : '浏览器本地存档无法读取。';
    prefs = emptyPreferences();
  }

  const filters: DirectoryFilters = { search: '', scope: 'all', topic: 'all' };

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

    const sections = buildDirectorySections(catalog, prefs.websites, prefs.favorites);
    const panel = document.getElementById('directory-panel');
    if (!panel) return;

    const allPublic = sections.flatMap((s) => s.sites);
    // Update topic counts
    for (const topic of siteTopics) {
      const countEl = document.querySelector(`[data-topic-count="${topic}"]`);
      if (countEl) {
        const count = allPublic.filter(
          (s) =>
            matchesWebsite(s, { search: filters.search, scope: filters.scope, topic }) &&
            s.topics?.includes(topic),
        ).length;
        countEl.textContent = String(count);
      }
    }

    const hasActiveFilter =
      filters.scope !== 'all' || filters.topic !== 'all' || filters.search.trim().length > 0;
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

        return `<section class="directory-section${sec.id === 'favorites' && !matched.length ? ' directory-section--empty-favorites' : ''}" id="${sec.id}">
  <div class="section-heading">
    <div>
      <span class="section-number">${sec.number}</span>
      <h2>${escapeHtml(sec.title)}</h2>
      <span class="section-count">${matched.length}</span>
    </div>
    ${sec.id === 'favorites' ? '<p class="section-hint">收藏仅保存在当前浏览器</p>' : ''}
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

  document.querySelectorAll<HTMLButtonElement>('[data-topic-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filters.topic = (btn.dataset.topicFilter ?? 'all') as TopicFilter;
      document.querySelectorAll<HTMLButtonElement>('[data-topic-filter]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderDirectory();
    });
  });

  document.getElementById('btn-reset-filters')?.addEventListener('click', () => {
    filters.search = '';
    filters.scope = 'all';
    filters.topic = 'all';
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
  const addDialog = document.getElementById('dialog-add-site') as HTMLDialogElement | null;
  const backupDialog = document.getElementById('dialog-backup') as HTMLDialogElement | null;
  const contactDialog = document.getElementById('dialog-contact') as HTMLDialogElement | null;

  document
    .getElementById('btn-open-add-site')
    ?.addEventListener('click', () => addDialog?.showModal());
  document
    .getElementById('btn-open-backup')
    ?.addEventListener('click', () => backupDialog?.showModal());

  let turnstileToken = '';
  let turnstileWidgetId: string | undefined;
  let turnstileLoaded = false;

  function loadTurnstileIfNeeded(): void {
    if (!config.turnstileSiteKey || turnstileLoaded) return;
    const container = document.getElementById('contact-turnstile-widget');
    if (!container) return;
    turnstileLoaded = true;
    const renderWidget = () => {
      if (!window.turnstile || !container) return;
      turnstileWidgetId = window.turnstile.render(container, {
        sitekey: config.turnstileSiteKey,
        theme: 'dark',
        callback: (token: string) => {
          turnstileToken = token;
        },
        'expired-callback': () => {
          turnstileToken = '';
        },
        'error-callback': () => {
          turnstileToken = '';
        },
      });
    };
    if (window.turnstile) {
      renderWidget();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = renderWidget;
    document.head.appendChild(script);
  }

  document.querySelectorAll('[data-open-contact]').forEach((el) => {
    el.addEventListener('click', () => {
      contactDialog?.showModal();
      loadTurnstileIfNeeded();
    });
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.closest('dialog')?.close();
    });
  });

  // Add personal website form
  const addForm = document.getElementById('add-site-form') as HTMLFormElement | null;
  const addErr = document.getElementById('add-site-error');
  addForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (addErr) addErr.hidden = true;
    const fd = new FormData(addForm);
    try {
      const normalized = normalizeWebsite({
        title: String(fd.get('title') ?? ''),
        url: String(fd.get('url') ?? ''),
        description: String(fd.get('description') ?? ''),
        language: String(fd.get('language') ?? 'zh-Hans') as SiteLanguage,
        serverScope: String(fd.get('serverScope') ?? 'universal') as ServerScope,
        topics: fd.getAll('topics').map(String) as SiteTopic[],
      });
      if (prefs.websites.some((w) => w.url === normalized.url)) {
        throw new Error('该网址已存在于你的个人网站列表中。');
      }
      const newSite: Website = {
        ...normalized,
        id: `custom:${crypto.randomUUID()}`,
        category: '我的网站',
        mark: normalized.title.slice(0, 2),
        custom: true,
      };
      savePrefs({ ...prefs, websites: [...prefs.websites, newSite] });
      addForm.reset();
      addDialog?.close();
    } catch (err) {
      if (addErr) {
        addErr.textContent = err instanceof Error ? err.message : '保存失败，请检查表单内容。';
        addErr.hidden = false;
      }
    }
  });

  // Backup export & import
  document.getElementById('btn-export-backup')?.addEventListener('click', () => {
    const backup = createNavigationBackup(prefs);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `poe2-navigation-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const importInput = document.getElementById('input-import-backup') as HTMLInputElement | null;
  const backupFeedback = document.getElementById('backup-feedback');
  importInput?.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file || !backupFeedback) return;
    backupFeedback.hidden = false;
    try {
      const text = await file.text();
      const parsed = parseNavigationBackup(text);
      const { preferences, summary } = mergeNavigationBackup(prefs, parsed, catalog);
      savePrefs(preferences);
      backupFeedback.className = 'form-success';
      backupFeedback.textContent = `导入成功：新增 ${summary.addedWebsites} 个个人网站，合并 ${summary.mergedWebsites} 个重复项，新增 ${summary.addedFavorites} 个收藏。`;
    } catch (err) {
      backupFeedback.className = 'form-error';
      backupFeedback.textContent = err instanceof Error ? err.message : '导入失败。';
    } finally {
      importInput.value = '';
    }
  });

  // Copy contact email
  document.getElementById('btn-copy-email')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const email = btn.dataset.email || '';
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      btn.textContent = '已复制';
      setTimeout(() => {
        btn.textContent = '复制邮箱';
      }, 1800);
    } catch {
      btn.textContent = email;
    }
  });

  // Contact author form (POST /api/contact)
  const contactForm = document.getElementById('contact-form') as HTMLFormElement | null;
  const catInput = document.getElementById('contact-category-input') as HTMLInputElement | null;
  const siteFields = document.getElementById('contact-site-fields');
  const msgArea = document.getElementById('contact-message') as HTMLTextAreaElement | null;
  const charCount = document.getElementById('contact-char-count');
  const contactFeedback = document.getElementById('contact-feedback');
  const contactSubmitBtn = document.getElementById(
    'contact-submit-btn',
  ) as HTMLButtonElement | null;

  document.querySelectorAll<HTMLButtonElement>('[data-contact-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.contactCategory || 'bug';
      if (catInput) catInput.value = cat;
      document.querySelectorAll<HTMLButtonElement>('[data-contact-category]').forEach((b) => {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      if (siteFields) {
        siteFields.hidden = cat !== 'share-site' && cat !== 'broken-link';
      }
      const req1 = document.getElementById('contact-site-req-mark');
      const req2 = document.getElementById('contact-url-req-mark');
      if (req1) req1.hidden = cat !== 'share-site';
      if (req2) req2.hidden = cat !== 'share-site';
    });
  });

  msgArea?.addEventListener('input', () => {
    if (charCount) charCount.textContent = `${msgArea.value.length} / 4000`;
  });

  contactForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!contactFeedback || !contactSubmitBtn) return;

    if (!config.contactEmail || !config.turnstileSiteKey) {
      contactFeedback.className = 'form-error';
      contactFeedback.textContent = '当前站长收件邮箱或人机验证尚未配置，暂不可通过表单提交。';
      contactFeedback.hidden = false;
      return;
    }

    const fd = new FormData(contactForm);
    const validation = validateContactDraft(
      {
        category: String(fd.get('category') ?? 'bug'),
        message: String(fd.get('message') ?? ''),
        websiteName: String(fd.get('websiteName') ?? ''),
        websiteUrl: String(fd.get('websiteUrl') ?? ''),
        replyEmail: String(fd.get('replyEmail') ?? ''),
        turnstileToken,
        honeypot: String(fd.get('honeypot') ?? ''),
      },
      true,
    );

    if (!validation.ok) {
      contactFeedback.className = 'form-error';
      contactFeedback.textContent = validation.message;
      contactFeedback.hidden = false;
      return;
    }

    contactSubmitBtn.disabled = true;
    contactSubmitBtn.textContent = '发送中...';
    contactFeedback.hidden = true;

    const result = await submitContact(validation.payload);
    if (result.ok) {
      contactFeedback.className = 'form-success';
      contactFeedback.textContent = '留言已私密发送给站长，感谢你的反馈！';
      contactFeedback.hidden = false;
      contactForm.reset();
      if (charCount) charCount.textContent = '0 / 4000';
      if (siteFields) siteFields.hidden = true;
      turnstileToken = '';
      if (window.turnstile && turnstileWidgetId) window.turnstile.reset(turnstileWidgetId);
    } else {
      contactFeedback.className = 'form-error';
      contactFeedback.textContent = result.message;
      contactFeedback.hidden = false;
      if (window.turnstile && turnstileWidgetId) {
        turnstileToken = '';
        window.turnstile.reset(turnstileWidgetId);
      }
    }

    contactSubmitBtn.disabled = false;
    contactSubmitBtn.textContent = '发送私密留言';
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
