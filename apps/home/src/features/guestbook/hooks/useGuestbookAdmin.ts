import { useCallback, useEffect, useRef, useState } from 'react';
import type { GuestbookMessage, GuestbookUpdate } from '../../../../shared/guestbook';
import {
  deleteGuestbook,
  GuestbookError,
  listGuestbook,
  updateGuestbook,
  type GuestbookFilter,
} from '../lib/guestbook-api';

export interface GuestbookReplyDraft {
  value: string;
  baseReply: string;
}

export function useGuestbookAdmin() {
  const [filter, setFilter] = useState<GuestbookFilter>('pending');
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [messages, setMessages] = useState<GuestbookMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, GuestbookReplyDraft>>({});
  const lock = useRef(false);

  const handleError = useCallback((reason: unknown) => {
    if (reason instanceof GuestbookError && [401, 403].includes(reason.status)) {
      setNeedsLogin(true);
      setMessages([]);
      setHasMore(false);
      setError('');
      return;
    }
    setError(reason instanceof Error ? reason.message : '请求失败，请重试。');
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listGuestbook(page, controller.signal, filter)
      .then((result) => {
        if (controller.signal.aborted) return;
        setMessages(result.messages);
        setHasMore(result.hasMore);
        setNeedsLogin(false);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) handleError(reason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, filter, revision, handleError]);

  async function mutate(id: string, update?: GuestbookUpdate): Promise<boolean> {
    if (lock.current || loading) return false;
    const submittedDraft = replyDrafts[id];
    lock.current = true;
    setPendingId(id);
    setError('');
    setNotice('');
    try {
      const saved = update ? await updateGuestbook(id, update) : null;
      if (!update) await deleteGuestbook(id);
      if (!update || update.reply !== undefined) {
        setReplyDrafts((current) => {
          // A later edit must survive completion of an earlier save.
          if (!current[id] || (update && current[id] !== submittedDraft)) return current;
          const next = { ...current };
          delete next[id];
          return next;
        });
      }
      const removed = !saved || (filter !== 'all' && saved.status !== filter);
      setMessages((current) =>
        removed
          ? current.filter((message) => message.id !== id)
          : current.map((message) => (message.id === id ? saved : message)),
      );
      setNotice(
        !saved
          ? '留言已删除。'
          : update?.status
            ? '留言状态已更新。'
            : saved.reply
              ? '站长回复已保存。'
              : '站长回复已清空。',
      );
      if (removed) {
        setLoading(true);
        if (messages.length === 1 && page > 0) setPage((value) => value - 1);
        else setRevision((value) => value + 1);
      }
      return true;
    } catch (reason) {
      handleError(reason);
      return false;
    } finally {
      lock.current = false;
      setPendingId(null);
    }
  }

  function changePage(next: number) {
    setMessages([]);
    setHasMore(false);
    setNotice('');
    setPage(Math.max(0, next));
  }

  function changeReply(message: GuestbookMessage, value: string) {
    setReplyDrafts((current) => {
      if (value === message.reply) {
        const next = { ...current };
        delete next[message.id];
        return next;
      }
      return {
        ...current,
        [message.id]: {
          value,
          baseReply: current[message.id]?.baseReply ?? message.reply,
        },
      };
    });
  }

  return {
    filter,
    page,
    messages,
    hasMore,
    loading,
    pendingId,
    needsLogin,
    error,
    notice,
    replyDrafts,
    changeReply,
    changeFilter: (next: GuestbookFilter) => {
      setMessages([]);
      setHasMore(false);
      setNotice('');
      setPage(0);
      setFilter(next);
    },
    refresh: () => setRevision((value) => value + 1),
    previousPage: () => changePage(page - 1),
    nextPage: () => changePage(page + 1),
    update: (id: string, value: GuestbookUpdate) => mutate(id, value),
    remove: (id: string) => mutate(id),
  };
}
