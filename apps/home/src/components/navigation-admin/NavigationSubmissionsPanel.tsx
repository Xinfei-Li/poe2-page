import { useEffect } from 'react';
import { useNavigationSubmissions } from '../../hooks/useNavigationSubmissions';
import type { NavigationSubmission } from '../../lib/navigation-admin-api';
import { SubmissionCard } from './SubmissionCard';
import { SubmissionFilters } from './SubmissionFilters';

interface Props {
  onUnauthorized: () => void;
  onRecommend: (submission: NavigationSubmission) => void;
}

export function NavigationSubmissionsPanel({ onUnauthorized, onRecommend }: Props) {
  const state = useNavigationSubmissions();
  const busy = state.loading || state.pendingId !== null;
  useEffect(() => {
    if (state.needsLogin) onUnauthorized();
  }, [state.needsLogin, onUnauthorized]);

  return (
    <>
      <div className="catalog-panel-heading">
        <div>
          <h2>网站投稿管理</h2>
          <p>
            用户主动新增的匿名网站记录，仅站长可见，不包含个人收藏列表。加入公共目录前需确认并保存。
          </p>
        </div>
      </div>
      <SubmissionFilters
        value={state.filter}
        disabled={busy}
        onChange={state.changeFilter}
        onRefresh={state.refresh}
      />
      {state.error && (
        <p className="navigation-admin-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="navigation-admin-notice" role="status" aria-live="polite">
        {state.loading ? '正在读取记录…' : state.notice}
      </div>
      <section className="submission-list" aria-label="网站投稿列表" aria-busy={state.loading}>
        {!state.loading && !state.error && state.submissions.length === 0 && (
          <p className="navigation-admin-empty">暂无符合条件的网站记录。</p>
        )}
        {state.submissions.map((submission) => (
          <SubmissionCard
            key={submission.id}
            submission={submission}
            disabled={busy}
            pending={state.pendingId === submission.id}
            onStatusChange={state.updateStatus}
            onDelete={state.remove}
            onRecommend={() => onRecommend(submission)}
          />
        ))}
      </section>
      <nav className="submission-pagination" aria-label="投稿列表分页">
        <button type="button" disabled={busy || state.page === 0} onClick={state.previousPage}>
          上一页
        </button>
        <span>第 {state.page + 1} 页</span>
        <button type="button" disabled={busy || !state.hasMore} onClick={state.nextPage}>
          下一页
        </button>
      </nav>
    </>
  );
}
