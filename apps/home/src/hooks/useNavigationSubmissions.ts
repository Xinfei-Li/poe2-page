import { useEffect, useState } from 'react';
import {
  deleteNavigationSubmission,
  listNavigationSubmissions,
  NavigationAdminError,
  SUBMISSION_PAGE_SIZE,
  updateNavigationSubmission,
  type NavigationSubmission,
  type SubmissionFilter,
  type SubmissionStatus,
} from '../lib/navigation-admin-api';

export function useNavigationSubmissions() {
  const [filter, setFilter] = useState<SubmissionFilter>('pending');
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [submissions, setSubmissions] = useState<NavigationSubmission[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  function handleError(reason: unknown) {
    if (reason instanceof NavigationAdminError && [401, 403].includes(reason.status)) {
      setNeedsLogin(true);
      setSubmissions([]);
      setHasMore(false);
      setError('');
      return;
    }
    setError(reason instanceof Error ? reason.message : '请求失败，请检查网络后重试。');
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setSubmissions([]);
    setHasMore(false);
    listNavigationSubmissions(filter, page * SUBMISSION_PAGE_SIZE, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setNeedsLogin(false);
        setSubmissions(result.submissions);
        setHasMore(result.hasMore);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) handleError(reason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filter, page, revision]);

  function changeFilter(nextFilter: SubmissionFilter) {
    setPage(0);
    setNotice('');
    setFilter(nextFilter);
  }

  async function mutate(id: string, status?: SubmissionStatus) {
    if (pendingId !== null) return;
    setPendingId(id);
    setError('');
    setNotice('');
    try {
      if (status) await updateNavigationSubmission(id, status);
      else await deleteNavigationSubmission(id);
      setNotice(status ? '记录状态已更新。' : '记录已删除。');
      // Keep controls disabled between the mutation and the effect that reloads the list.
      setLoading(true);
      const removesRow = !status || (filter !== 'all' && filter !== status);
      if (removesRow && submissions.length === 1 && page > 0) setPage(page - 1);
      else setRevision((value) => value + 1);
    } catch (reason) {
      handleError(reason);
    } finally {
      setPendingId(null);
    }
  }

  return {
    filter,
    page,
    submissions,
    hasMore,
    loading,
    pendingId,
    needsLogin,
    error,
    notice,
    changeFilter,
    refresh: () => setRevision((value) => value + 1),
    previousPage: () => {
      setNotice('');
      setPage((value) => Math.max(0, value - 1));
    },
    nextPage: () => {
      setNotice('');
      setPage((value) => value + 1);
    },
    updateStatus: (id: string, status: SubmissionStatus) => mutate(id, status),
    remove: (id: string) => mutate(id),
  };
}
