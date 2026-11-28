import { useState } from 'react';
import {
  catalogWebsiteUrl,
  isUnlistedTool,
  type CatalogSite,
} from '../../../../shared/navigation-catalog';
import { serverScopeLabels, topicLabels } from '../../../../shared/navigation-taxonomy';

const languageLabels = { 'zh-Hant': '繁', 'zh-Hans': '简', en: 'En', all: '全' } as const;

interface Props {
  site: CatalogSite;
  disabled: boolean;
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onMove: (direction: -1 | 1) => void;
  onToggleHidden: () => void;
  onDelete: () => void;
}

export function CatalogCard({
  site,
  disabled,
  first,
  last,
  onEdit,
  onMove,
  onToggleHidden,
  onDelete,
}: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const url = catalogWebsiteUrl(site.url);
  const unlisted = isUnlistedTool(site.id);
  return (
    <article className="catalog-admin-card" aria-labelledby={`catalog-site-${site.id}`}>
      <div className="catalog-card-heading">
        <span className="catalog-card-mark" aria-hidden="true">
          {site.mark}
        </span>
        <h3 id={`catalog-site-${site.id}`}>{site.title}</h3>
        <span className="submission-language">{languageLabels[site.language]}</span>
        <span className="submission-status">
          {unlisted ? '已移出导航' : site.hidden ? '已隐藏' : '已显示'}
        </span>
      </div>
      {url ? (
        <a className="submission-url" href={url} target="_blank" rel="noopener noreferrer nofollow">
          {site.url} ↗
        </a>
      ) : (
        <span className="submission-url">{site.url}</span>
      )}
      {site.description && <p className="submission-description">{site.description}</p>}
      {unlisted && <p>入口已移至 xinfei.li；保留原网址、后台记录和存档，不在本站公共导航显示。</p>}
      <p className="catalog-card-metadata">
        {site.category}
        {site.authorLabel && ` · ${site.authorLabel}`}
      </p>
      <ul className="catalog-card-taxonomy" aria-label="区服与用途">
        <li>区服：{serverScopeLabels[site.serverScope ?? 'unknown']}</li>
        {site.topics?.length ? (
          site.topics.map((topic) => <li key={topic}>{topicLabels[topic]}</li>)
        ) : (
          <li className="catalog-topic-empty">用途未设置</li>
        )}
      </ul>
      <div className="submission-actions" role="group" aria-label={`管理公共卡片 ${site.title}`}>
        <button type="button" disabled={disabled} onClick={onEdit}>
          编辑
        </button>
        <button type="button" disabled={disabled || first} onClick={() => onMove(-1)}>
          上移
        </button>
        <button type="button" disabled={disabled || last} onClick={() => onMove(1)}>
          下移
        </button>
        <button type="button" disabled={disabled || unlisted} onClick={onToggleHidden}>
          {unlisted ? '已移出导航' : site.hidden ? '显示' : '隐藏'}
        </button>
        <button
          type="button"
          disabled={disabled}
          className="submission-delete"
          onClick={() => setConfirmDelete(true)}
        >
          删除卡片
        </button>
      </div>
      {confirmDelete && (
        <div className="submission-confirm" role="group" aria-label="确认删除公共卡片">
          <p>从公共目录删除「{site.title}」？访客浏览器中的收藏记录不会被修改。</p>
          <button
            type="button"
            className="submission-delete"
            disabled={disabled}
            onClick={onDelete}
          >
            确认删除
          </button>
          <button type="button" disabled={disabled} onClick={() => setConfirmDelete(false)}>
            取消删除
          </button>
        </div>
      )}
    </article>
  );
}
