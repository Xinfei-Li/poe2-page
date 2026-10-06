import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import { CatalogAdminPanel } from '../components/navigation-admin/CatalogAdminPanel';
import type { CatalogPrefill } from '../components/navigation-admin/CatalogEditor';
import { NavigationSubmissionsPanel } from '../components/navigation-admin/NavigationSubmissionsPanel';
import { NavigationAnalytics } from '../components/navigation-admin/NavigationAnalytics';
import { GuestbookAdminPanel } from '../components/navigation-admin/GuestbookAdminPanel';
import '../styles/navigation-admin.css';

type AdminTab = 'catalog' | 'submissions' | 'analytics' | 'guestbook';
const tabs: readonly { id: AdminTab; label: string }[] = [
  { id: 'catalog', label: '网站卡片' },
  { id: 'submissions', label: '用户推荐' },
  { id: 'analytics', label: '访问统计' },
  { id: 'guestbook', label: '留言管理' },
];

export default function NavigationAdmin() {
  const [activeTab, setActiveTab] = useState<AdminTab>('catalog');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [guestbookOpened, setGuestbookOpened] = useState(false);
  const [prefill, setPrefill] = useState<CatalogPrefill | null>(null);
  const requireLogin = useCallback(() => setNeedsLogin(true), []);

  useEffect(() => {
    document.title = '站长管理 · Poe2.page';
  }, []);

  useEffect(() => {
    if (activeTab === 'guestbook') setGuestbookOpened(true);
  }, [activeTab]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let target: number;
    if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') target = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = tabs.length - 1;
    else return;
    event.preventDefault();
    setActiveTab(tabs[target].id);
    document.getElementById(`admin-tab-${tabs[target].id}`)?.focus();
  }

  return (
    <div className="navigation-admin">
      <header className="navigation-admin-header">
        <a className="navigation-admin-brand" href="/">
          Poe2.page
        </a>
        <div className="navigation-admin-header-actions">
          <a href="/">返回首页 ↗</a>
          {!needsLogin && (
            <form method="post" action="/market/logout?next=/admin">
              <button type="submit">退出登录</button>
            </form>
          )}
        </div>
      </header>
      <main className="navigation-admin-main">
        <div className="navigation-admin-intro">
          <h1>站长管理</h1>
          <p>维护公共网站卡片，查看用户推荐、访问统计与留言。</p>
        </div>
        {needsLogin ? (
          <section
            className="navigation-admin-login"
            aria-labelledby="navigation-admin-login-title"
          >
            <h2 id="navigation-admin-login-title">请先登录站长后台</h2>
            <p>会话已过期，请重新登录后继续管理。</p>
            <a className="navigation-admin-login-link" href="/market/login?next=/admin">
              站长登录
            </a>
          </section>
        ) : (
          <>
            <div className="navigation-admin-tabs" role="tablist" aria-label="站长管理内容">
              {tabs.map((tab, index) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`admin-tab-${tab.id}`}
                  aria-controls={`admin-panel-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKey(event, index)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <section
              id="admin-panel-catalog"
              role="tabpanel"
              aria-labelledby="admin-tab-catalog"
              hidden={activeTab !== 'catalog'}
            >
              <CatalogAdminPanel prefill={prefill} onUnauthorized={requireLogin} />
            </section>
            <section
              id="admin-panel-submissions"
              role="tabpanel"
              aria-labelledby="admin-tab-submissions"
              hidden={activeTab !== 'submissions'}
            >
              <NavigationSubmissionsPanel
                onUnauthorized={requireLogin}
                onRecommend={(submission) => {
                  setPrefill({
                    title: submission.title,
                    url: submission.url,
                    description: submission.description,
                    language: submission.language,
                  });
                  setActiveTab('catalog');
                }}
              />
            </section>
            <section
              id="admin-panel-analytics"
              role="tabpanel"
              aria-labelledby="admin-tab-analytics"
              hidden={activeTab !== 'analytics'}
            >
              {activeTab === 'analytics' && <NavigationAnalytics />}
            </section>
            <section
              id="admin-panel-guestbook"
              role="tabpanel"
              aria-labelledby="admin-tab-guestbook"
              hidden={activeTab !== 'guestbook'}
            >
              {guestbookOpened && <GuestbookAdminPanel onUnauthorized={requireLogin} />}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
