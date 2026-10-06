import { useEffect } from 'react';
import { useGuestbookAdmin } from '../../hooks/useGuestbookAdmin';
import { guestbookStatusLabels, guestbookStatuses } from '../../../shared/guestbook';
import type { GuestbookFilter } from '../../lib/guestbook-api';
import { GuestbookPagination } from '../guestbook/GuestbookPagination';
import { GuestbookAdminCard } from './GuestbookAdminCard';
import '../../styles/guestbook.css';

export function GuestbookAdminPanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const state = useGuestbookAdmin();
  const busy = state.loading || state.pendingId !== null;
  useEffect(() => {
    if (state.needsLogin) onUnauthorized();
  }, [state.needsLogin, onUnauthorized]);

  return (
    <div className="guestbook-admin">
      <div className="catalog-panel-heading">
        <div>
          <h2>留言管理</h2>
          <p>审核后公开访客留言，可回复或隐藏。删除会同时移除留言和回复。</p>
        </div>
      </div>
      <div className="guestbook-admin-toolbar">
        <label>
          筛选留言状态
          <select
            value={state.filter}
            disabled={busy}
            onChange={(event) => state.changeFilter(event.target.value as GuestbookFilter)}
          >
            {guestbookStatuses.map((status) => (
              <option key={status} value={status}>
                {guestbookStatusLabels[status]}
              </option>
            ))}
            <option value="all">全部</option>
          </select>
        </label>
        <button type="button" disabled={busy} onClick={state.refresh}>
          刷新留言
        </button>
      </div>
      {state.error && (
        <p className="guestbook-error" role="alert">
          {state.error}
        </p>
      )}
      <div className="guestbook-notice" role="status">
        {state.loading ? '正在读取留言…' : state.notice}
      </div>
      <section className="guestbook-list" aria-label="留言管理列表" aria-busy={state.loading}>
        {!state.loading && !state.error && state.messages.length === 0 && (
          <p className="guestbook-empty">暂无符合条件的留言。</p>
        )}
        {state.messages.map((message) => (
          <GuestbookAdminCard
            key={message.id}
            message={message}
            disabled={busy}
            pending={state.pendingId === message.id}
            draft={state.replyDrafts[message.id]}
            onReplyChange={state.changeReply}
            onUpdate={state.update}
            onDelete={state.remove}
          />
        ))}
      </section>
      <GuestbookPagination
        label="留言管理分页"
        page={state.page}
        hasMore={state.hasMore}
        disabled={busy}
        onPrevious={state.previousPage}
        onNext={state.nextPage}
      />
    </div>
  );
}
