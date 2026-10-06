import { useState } from 'react';
import {
  guestbookLimits,
  guestbookStatusLabels,
  guestbookUpdate,
  type GuestbookMessage,
  type GuestbookUpdate,
} from '../../../shared/guestbook';
import { guestbookTime } from '../../lib/guestbook-api';
import type { GuestbookReplyDraft } from '../../hooks/useGuestbookAdmin';

interface Props {
  message: GuestbookMessage;
  disabled: boolean;
  pending: boolean;
  draft?: GuestbookReplyDraft;
  onReplyChange: (message: GuestbookMessage, value: string) => void;
  onUpdate: (id: string, update: GuestbookUpdate) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}

export function GuestbookAdminCard({
  message,
  disabled,
  pending,
  draft,
  onReplyChange,
  onUpdate,
  onDelete,
}: Props) {
  const [replyError, setReplyError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reply = draft?.value ?? message.reply;
  const hasDraft = draft !== undefined;
  const replyChangedElsewhere = draft !== undefined && draft.baseReply !== message.reply;

  async function saveReply() {
    setReplyError('');
    const update = guestbookUpdate({ reply });
    if (!update) {
      setReplyError('回复不能超过 1000 字，且不能包含控制字符。');
      return;
    }
    await onUpdate(message.id, update);
  }

  return (
    <article
      className="guestbook-admin-card"
      aria-labelledby={`guestbook-admin-title-${message.id}`}
      data-message-id={message.id}
      aria-busy={pending}
    >
      <header className="guestbook-message-heading">
        <h3 id={`guestbook-admin-title-${message.id}`}>{message.name}</h3>
        <span className={`guestbook-status guestbook-status--${message.status}`}>
          {guestbookStatusLabels[message.status]}
        </span>
      </header>
      <time dateTime={new Date(message.createdAt).toISOString()}>
        {guestbookTime(message.createdAt)}
      </time>
      <p className="guestbook-text">{message.content}</p>
      <form
        className="guestbook-reply-editor"
        aria-label="编辑站长回复"
        onSubmit={(event) => {
          event.preventDefault();
          void saveReply();
        }}
      >
        <label htmlFor={`guestbook-reply-${message.id}`}>站长回复</label>
        <textarea
          id={`guestbook-reply-${message.id}`}
          value={reply}
          rows={3}
          maxLength={guestbookLimits.reply}
          disabled={disabled}
          onChange={(event) => onReplyChange(message, event.target.value)}
          aria-describedby={`guestbook-reply-help-${message.id}`}
        />
        <div className="guestbook-reply-actions">
          <span id={`guestbook-reply-help-${message.id}`}>
            留空并保存可清除回复；保存回复不改变公开状态。
          </span>
          <button type="submit" disabled={disabled || !hasDraft}>
            保存回复
          </button>
        </div>
        {hasDraft && (
          <p className="guestbook-draft-notice" aria-live="polite">
            {replyChangedElsewhere
              ? '这条留言的回复已更新，你未保存的内容已保留。保存会替换当前回复。'
              : '此留言有未保存回复；筛选或调整公开状态后仍可继续编辑。'}
          </p>
        )}
        {replyError && (
          <p className="guestbook-error" role="alert">
            {replyError}
          </p>
        )}
      </form>
      <div className="guestbook-admin-actions">
        {message.status !== 'published' && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void onUpdate(message.id, { status: 'published' })}
          >
            公开留言
          </button>
        )}
        {message.status !== 'hidden' && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void onUpdate(message.id, { status: 'hidden' })}
          >
            隐藏留言
          </button>
        )}
        <button
          className="guestbook-delete"
          type="button"
          disabled={disabled || confirmDelete}
          onClick={() => setConfirmDelete(true)}
        >
          删除留言
        </button>
      </div>
      {confirmDelete && (
        <div className="guestbook-delete-confirm" role="group" aria-label="确认删除留言">
          <p>永久删除这条留言及站长回复？此操作无法撤销。</p>
          <button type="button" disabled={disabled} onClick={() => void onDelete(message.id)}>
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
