import { Button } from '@poe2-page/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@poe2-page/ui/tabs';
import { NavigationAnalytics } from '../../analytics/components/NavigationAnalytics';
import { GuestbookAdminPanel } from '../../guestbook/components/GuestbookAdminPanel';
import { adminTabs } from '../data/admin-tabs';
import type { NavigationAdministration } from '../hooks/useNavigationAdministration';
import { CatalogAdminPanel } from './CatalogAdminPanel';
import { NavigationSubmissionsPanel } from './NavigationSubmissionsPanel';

export function NavigationAdminWorkspace({ state }: { state: NavigationAdministration }) {
  const { activeTab, selectTab, needsLogin, guestbookOpened, prefill, requireLogin, recommend } =
    state;
  return (
    <Tabs className="navigation-admin block" value={activeTab} onValueChange={selectTab}>
      <header className="navigation-admin-header">
        <a className="navigation-admin-brand" href="/">
          Poe2.page
        </a>
        <div className="navigation-admin-header-actions">
          <a href="/">返回首页 ↗</a>
          {!needsLogin && (
            <form method="post" action="/market/logout?next=/admin">
              <Button type="submit">退出登录</Button>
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
            <TabsList
              className="navigation-admin-tabs w-full justify-start rounded-none bg-transparent p-0 group-data-[orientation=horizontal]/tabs:h-auto"
              aria-label="站长管理内容"
            >
              {adminTabs.map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  id={`admin-tab-${tab.id}`}
                  aria-controls={`admin-panel-${tab.id}`}
                  className="h-auto flex-none group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none"
                >
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="catalog" forceMount asChild>
              <section
                id="admin-panel-catalog"
                aria-labelledby="admin-tab-catalog"
                hidden={activeTab !== 'catalog'}
              >
                <CatalogAdminPanel prefill={prefill} onUnauthorized={requireLogin} />
              </section>
            </TabsContent>
            <TabsContent value="submissions" forceMount asChild>
              <section
                id="admin-panel-submissions"
                aria-labelledby="admin-tab-submissions"
                hidden={activeTab !== 'submissions'}
              >
                <NavigationSubmissionsPanel onUnauthorized={requireLogin} onRecommend={recommend} />
              </section>
            </TabsContent>
            <TabsContent value="analytics" forceMount asChild>
              <section
                id="admin-panel-analytics"
                aria-labelledby="admin-tab-analytics"
                hidden={activeTab !== 'analytics'}
              >
                {activeTab === 'analytics' && <NavigationAnalytics />}
              </section>
            </TabsContent>
            <TabsContent value="guestbook" forceMount asChild>
              <section
                id="admin-panel-guestbook"
                aria-labelledby="admin-tab-guestbook"
                hidden={activeTab !== 'guestbook'}
              >
                {guestbookOpened && <GuestbookAdminPanel onUnauthorized={requireLogin} />}
              </section>
            </TabsContent>
          </>
        )}
      </main>
    </Tabs>
  );
}
