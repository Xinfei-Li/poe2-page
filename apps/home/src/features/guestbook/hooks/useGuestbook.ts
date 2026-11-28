import { useEffect, useState } from 'react';
import type { GuestbookMessage } from '../../../../shared/guestbook';
import { listGuestbook } from '../lib/guestbook-api';

export function useGuestbook() {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [messages, setMessages] = useState<GuestbookMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setMessages([]);
    setHasMore(false);
    listGuestbook(page, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setMessages(result.messages);
        setHasMore(result.hasMore);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : '无法读取留言，请重试。');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, revision]);

  return {
    messages,
    page,
    hasMore,
    loading,
    error,
    refresh: () => setRevision((value) => value + 1),
    previousPage: () => setPage((value) => Math.max(0, value - 1)),
    nextPage: () => setPage((value) => value + 1),
  };
}
