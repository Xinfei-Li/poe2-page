import { useState } from 'react';
import {
  safeSubmissionUrl,
  type NavigationSubmission,
  type SubmissionStatus,
} from '../../lib/navigation-admin-api';

const languageLabels = { 'zh-Hant': '繁', 'zh-Hans': '简', en: 'En', all: '全' } as const;
const statusLabels = { pending: '待查看', reviewed: '已查看', dismissed: '已忽略' } as const;

interface Props {
  submission: NavigationSubmission;
  disabled: boolean;
  pending: boolean;
  onStatusChange: (id: string, status: SubmissionStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRecommend: () => void;
}

function displayDate(value: number): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '时间未知'
    : date.toLocaleString('zh-CN', { hour12: false });
}

export function SubmissionCard({
  submission,
  disabled,
  pending,
  onStatusChange,
  onDelete,
  onRecommend,
}: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const url = safeSubmissionUrl(submission.url);

  return (
    <article
      className="submission-card"
      aria-labelledby={`submission-${submission.id}`}
      aria-busy={pending}
    >
      <div className="submission-heading">
        <h2 id={`submission-${submission.id}`}>{submission.title}</h2>
        <span
          className="submission-language"
          aria-label={`网站语言：${languageLabels[submission.language]}`}
        >
          {languageLabels[submission.language]}
        </span>
        <span className={`submission-status submission-status--${submission.status}`}>
          {statusLabels[submission.status]}
        </span>
      </div>
      {url ? (
        <a className="submission-url" href={url} target="_blank" rel="noopener noreferrer nofollow">
          {submission.url}
          <span className="submission-external" aria-label="在新标签页打开">
            ↗
          </span>
        </a>
      ) : (
        <span className="submission-url">{submission.url}</span>
      )}
      {submission.description && <p className="submission-description">{submission.description}</p>}
      <div className="submission-bottom">
        <time dateTime={new Date(submission.createdAt).toISOString()}>
          {displayDate(submission.createdAt)}
        </time>
        <div className="submission-actions" role="group" aria-label={`管理 ${submission.title}`}>
          <button type="button" disabled={disabled} onClick={onRecommend}>
            加入公共目录
          </button>
          {submission.status !== 'reviewed' && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void onStatusChange(submission.id, 'reviewed')}
            >
              标为已查看
            </button>
          )}
          {submission.status !== 'dismissed' && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void onStatusChange(submission.id, 'dismissed')}
            >
              忽略
            </button>
          )}
          {submission.status !== 'pending' && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void onStatusChange(submission.id, 'pending')}
            >
              恢复待查看
            </button>
          )}
          <button
            type="button"
            className="submission-delete"
            disabled={disabled}
            onClick={() => setConfirmDelete(true)}
          >
            删除
          </button>
        </div>
      </div>
      {confirmDelete && (
        <div className="submission-confirm" role="group" aria-label="确认删除记录">
          <p>删除这条后台记录？用户浏览器中保存的网站不受影响。</p>
          <button
            type="button"
            className="submission-delete"
            disabled={disabled}
            onClick={() => void onDelete(submission.id)}
          >
            确认删除
          </button>
          <button type="button" disabled={disabled} onClick={() => setConfirmDelete(false)}>
            取消
          </button>
        </div>
      )}
    </article>
  );
}
