import { useEffect, useRef, useState } from 'react';
import { useCatalogAdmin } from '../hooks/useCatalogAdmin';
import { CatalogCard } from './CatalogCard';
import { CatalogEditor, type CatalogDraft, type CatalogPrefill } from './CatalogEditor';
import { serverScopeLabels, topicLabels } from '../../../../shared/navigation-taxonomy';
import '../../../styles/catalog-taxonomy-admin.css';

interface Props {
  prefill: CatalogPrefill | null;
  onUnauthorized: () => void;
}

const sections = [
  { value: 'websites', label: '常用网站' },
  { value: 'tools', label: '工具目录' },
] as const;

export function CatalogAdminPanel({ prefill, onUnauthorized }: Props) {
  const state = useCatalogAdmin(onUnauthorized);
  const [search, setSearch] = useState('');
  const [section, setSection] = useState('all');
  const [draft, setDraft] = useState<CatalogDraft | null>(null);
  const [queuedPrefill, setQueuedPrefill] = useState<CatalogPrefill | null>(null);
  const handledPrefill = useRef<CatalogPrefill | null>(null);
  const busy = state.loading || state.pending;

  useEffect(() => {
    if (!prefill || handledPrefill.current === prefill) return;
    handledPrefill.current = prefill;
    if (draft) setQueuedPrefill(prefill);
    else {
      setQueuedPrefill(null);
      setDraft({ key: crypto.randomUUID(), prefill });
    }
  }, [prefill, draft]);

  const term = search.trim().toLowerCase();
  const matches = (site: (typeof state.sites)[number]) =>
    [
      site.title,
      site.url,
      site.category,
      site.authorLabel ?? '',
      serverScopeLabels[site.serverScope ?? 'unknown'],
      ...(site.topics ?? []).map((topic) => topicLabels[topic]),
    ]
      .join(' ')
      .toLowerCase()
      .includes(term);
  const nextPosition = Math.min(
    1_000_000,
    Math.max(-1, ...state.sites.map((site) => site.position)) + 1,
  );
  return (
    <>
      <div className="catalog-panel-heading">
        <div>
          <h2>网站卡片</h2>
          <p>管理所有访客看到的公共目录。隐藏或删除不会修改访客浏览器中的收藏记录。</p>
        </div>
        <button
          type="button"
          disabled={busy || draft !== null || queuedPrefill !== null}
          onClick={() => {
            state.clearFeedback();
            setDraft({ key: crypto.randomUUID() });
          }}
        >
          新增公共卡片
        </button>
      </div>
      {queuedPrefill && (
        <div className="submission-confirm" role="group" aria-label="确认打开推荐编辑稿">
          <p role="alert">
            {draft
              ? `当前编辑稿尚未关闭。是否放弃当前编辑稿，改为添加推荐「${queuedPrefill.title}」？`
              : `当前编辑已结束，可继续添加推荐「${queuedPrefill.title}」。`}
          </p>
          <button type="button" disabled={busy} autoFocus onClick={() => setQueuedPrefill(null)}>
            {draft ? '保留当前编辑稿' : '取消添加推荐'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              state.clearFeedback();
              setDraft({ key: crypto.randomUUID(), prefill: queuedPrefill });
              setQueuedPrefill(null);
            }}
          >
            {draft ? '放弃并添加推荐' : '编辑这条推荐'}
          </button>
        </div>
      )}
      {draft && (
        <CatalogEditor
          key={draft.key}
          draft={draft}
          nextPosition={nextPosition}
          pending={busy}
          error={state.error}
          onSave={state.save}
          onClose={() => setDraft(null)}
        />
      )}
      <div className="catalog-admin-toolbar">
        <label>
          搜索卡片
          <input
            type="search"
            value={search}
            placeholder="名称、网址、分类、区服或用途"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>
          筛选目录
          <select value={section} onChange={(event) => setSection(event.target.value)}>
            <option value="all">全部目录</option>
            <option value="websites">常用网站</option>
            <option value="tools">工具目录</option>
          </select>
        </label>
        <button type="button" disabled={busy || draft !== null} onClick={state.refresh}>
          刷新目录
        </button>
        <button
          type="button"
          disabled={busy || draft !== null || !state.loaded}
          onClick={state.exportBackup}
        >
          导出目录备份
        </button>
      </div>
      {!draft && state.error && (
        <p className="navigation-admin-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="navigation-admin-notice" role="status" aria-live="polite">
        {state.loading ? '正在读取公共目录…' : state.notice}
      </div>
      {term && <p className="catalog-search-note">排序按所属分组的全部卡片进行。</p>}
      <section className="catalog-admin-list" aria-label="公共网站卡片列表" aria-busy={busy}>
        {!state.loading &&
          !state.error &&
          !state.sites.some(
            (site) => (section === 'all' || site.section === section) && matches(site),
          ) && <p className="navigation-admin-empty">暂无符合条件的公共卡片。</p>}
        {sections
          .filter((group) => section === 'all' || group.value === section)
          .map((group) => {
            const siblings = state.sites.filter((site) => site.section === group.value);
            const visible = siblings.filter(matches);
            if (!visible.length) return null;
            return (
              <section
                className="catalog-admin-group"
                key={group.value}
                aria-labelledby={`catalog-group-${group.value}`}
              >
                <h3 id={`catalog-group-${group.value}`}>
                  {group.label} <span>{visible.length}</span>
                </h3>
                {visible.map((site) => (
                  <CatalogCard
                    key={site.id}
                    site={site}
                    disabled={busy || draft !== null || queuedPrefill !== null}
                    first={siblings[0]?.id === site.id}
                    last={siblings.at(-1)?.id === site.id}
                    onEdit={() => {
                      state.clearFeedback();
                      setDraft({ key: crypto.randomUUID(), site });
                    }}
                    onMove={(direction) => {
                      void state.move(site.id, direction);
                    }}
                    onToggleHidden={() => {
                      void state.toggleHidden(site);
                    }}
                    onDelete={() => {
                      void state.remove(site.id);
                    }}
                  />
                ))}
              </section>
            );
          })}
      </section>
    </>
  );
}
