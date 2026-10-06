import { useEffect } from 'react';
import { SubmissionCard } from '../components/navigation-admin/SubmissionCard';
import { SubmissionFilters } from '../components/navigation-admin/SubmissionFilters';
import { useNavigationSubmissions } from '../hooks/useNavigationSubmissions';
import '../styles/navigation-admin.css';

export default function NavigationAdmin() {
  const state = useNavigationSubmissions();
  const busy = state.loading || state.pendingId !== null;

  useEffect(() => {
    document.title = '网站投稿管理 · Poe2.page';
  }, []);

  return (
    <div className="navigation-admin">
      <header className="navigation-admin-header">
        <a className="navigation-admin-brand" href="/">
          Poe2.page
        </a>
        <a href="/">返回首页 ↗</a>
      </header>
      <main className="navigation-admin-main">
        <div className="navigation-admin-intro">
          <h1>网站投稿管理</h1>
          <p>
            用户主动新增的匿名网站记录，仅站长可见；不会自动加入公共导航，也不包含个人收藏列表。
          </p>
        </div>

        {state.needsLogin ? (
          <section
            className="navigation-admin-login"
            aria-labelledby="navigation-admin-login-title"
          >
            <h2 id="navigation-admin-login-title">请先登录站长后台</h2>
            <p>登录后可查看和管理网站投稿。</p>
            <a
              className="navigation-admin-login-link"
              href="/market/login?next=/market/navigation-admin"
            >
              站长登录
            </a>
          </section>
        ) : (
          <>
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
            <section
              className="submission-list"
              aria-label="网站投稿列表"
              aria-busy={state.loading}
            >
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
                />
              ))}
            </section>
            <nav className="submission-pagination" aria-label="投稿列表分页">
              <button
                type="button"
                disabled={busy || state.page === 0}
                onClick={state.previousPage}
              >
                上一页
              </button>
              <span>第 {state.page + 1} 页</span>
              <button type="button" disabled={busy || !state.hasMore} onClick={state.nextPage}>
                下一页
              </button>
            </nav>
          </>
        )}
      </main>
    </div>
  );
}
