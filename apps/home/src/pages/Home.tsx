import { useEffect, useState } from 'react';
import { Compass } from '../components/artwork/Compass';
import { AddWebsiteDialog } from '../components/AddWebsiteDialog';
import { CardSizeControl } from '../components/CardSizeControl';
import { NavigationDialog } from '../components/NavigationDialog';
import { NavigationIcon } from '../components/NavigationIcon';
import { NavigationBackupControl } from '../components/NavigationBackupControl';
import { WebsiteCard } from '../components/WebsiteCard';
import { useNavigation } from '../hooks/useNavigation';
import { useWebsiteCatalog } from '../hooks/useWebsiteCatalog';
import { useDirectoryFilters } from '../hooks/useDirectoryFilters';
import { NavigationFilters } from '../components/NavigationFilters';
import { Guestbook } from '../components/guestbook/Guestbook';
import type { Website } from '../lib/navigation';
import { trackPageView, trackSiteClick } from '../lib/navigation-analytics';

export default function Home() {
  useEffect(() => trackPageView(), []);
  const catalog = useWebsiteCatalog();
  const navigation = useNavigation(catalog.sites);
  const { preferences, notice } = navigation;
  const [dialog, setDialog] = useState<'add' | null>(null);
  const [removing, setRemoving] = useState<Website | null>(null);
  const pending = preferences.websites.filter((site) => site.submissionPending).length;
  const commonWebsites: Website[] = catalog.sites.filter((site) => site.section === 'websites');
  const toolWebsites: Website[] = catalog.sites.filter((site) => site.section === 'tools');
  const allWebsites: Website[] = [...catalog.sites, ...preferences.websites];
  const filters = useDirectoryFilters(allWebsites);
  const favorites = preferences.favorites.flatMap(
    (id) => allWebsites.find((site) => site.id === id) ?? [],
  );
  const sections = [
    {
      id: 'favorites',
      title: '最爱的网站',
      number: '01',
      sites: favorites,
      empty: '点击卡片上的星标，将网站放在这里。',
    },
    {
      id: 'websites',
      title: '常用网站',
      number: '02',
      sites: [...commonWebsites, ...preferences.websites].filter(
        (site) => !preferences.favorites.includes(site.id),
      ),
      empty: '暂无网站。',
    },
    {
      id: 'tools',
      title: '工具目录',
      number: '03',
      sites: toolWebsites.filter((site) => !preferences.favorites.includes(site.id)),
      empty: '暂无工具。',
    },
  ];
  return (
    <>
      <a className="skip-link" href="#favorites">
        跳转到网站导航
      </a>
      <header className="navigation-header">
        <a className="navigation-brand" href="/" aria-label="Poe2.page 首页">
          <span className="brand-symbol">
            <Compass />
          </span>
          <h1>
            Poe2<span>.page</span>
          </h1>
        </a>
        <nav aria-label="主导航">
          <a href="#favorites">最爱</a>
          <a href="#websites">常用网站</a>
          <a href="#tools">工具目录</a>
          <a href="#guestbook">留言板</a>
        </nav>
        <div className="header-actions">
          <CardSizeControl size={preferences.size} onSize={navigation.setSize} />
          <button className="primary-button" onClick={() => setDialog('add')}>
            <NavigationIcon name="plus" />
            新增网站
          </button>
        </div>
      </header>
      <main className="navigation-shell" data-card-size={preferences.size}>
        <div className="directory-heading">
          <div>
            <p className="directory-kicker">PATH OF EXILE II</p>
            <p className="directory-caption">你的流放之路，从这里出发。</p>
          </div>
          <label className="site-search">
            <NavigationIcon name="search" />
            <span className="sr-only">搜索网站</span>
            <input
              type="search"
              placeholder="搜索网站或工具"
              value={filters.search}
              onChange={(event) => filters.setSearch(event.target.value)}
            />
          </label>
        </div>
        <NavigationFilters filters={filters} />
        {notice && (
          <div className="navigation-notice" role="status" aria-label="导航操作提示">
            <span>{notice}</span>
            <button
              className="icon-button"
              aria-label="关闭提示"
              onClick={() => navigation.setNotice('')}
            >
              <NavigationIcon name="close" />
            </button>
          </div>
        )}
        {!catalog.loaded && catalog.loading && (
          <div className="navigation-notice" role="status" aria-label="网站目录加载状态">
            正在加载网站目录，你的个人网站仍可使用。
          </div>
        )}
        {catalog.isCached && catalog.cachedAt && (
          <div
            className="navigation-notice"
            role={catalog.error ? 'alert' : 'status'}
            aria-label={catalog.error ? '网站目录加载失败' : '网站目录缓存状态'}
          >
            <span>
              正在显示最近保存的目录（
              {new Date(catalog.cachedAt).toLocaleString('zh-CN', { hour12: false })}）
              {catalog.loading ? '，正在核对更新。' : '，网络恢复后可重试更新。'}
            </span>
            {catalog.error && (
              <button className="quiet-button" onClick={catalog.refresh}>
                重试加载目录
              </button>
            )}
          </div>
        )}
        {catalog.error && !catalog.isCached && (
          <div className="navigation-notice" role="alert" aria-label="网站目录加载失败">
            <span>
              {catalog.loaded
                ? '网站目录暂时无法更新，已保留上次加载的内容。'
                : '暂时无法读取网站目录，你的个人网站仍可使用。'}
            </span>
            <button className="quiet-button" onClick={catalog.refresh}>
              重试加载目录
            </button>
          </div>
        )}
        {pending > 0 && (
          <div className="pending-submissions" role="region" aria-label="待提交网站">
            <p>{pending} 个网站尚未提交给站长，已保存在此浏览器。</p>
            <button
              className="quiet-button"
              disabled={navigation.sending}
              onClick={navigation.retrySubmissions}
            >
              {navigation.sending ? '正在提交…' : '重试提交'}
            </button>
          </div>
        )}
        <div className="directory-panel">
          {sections.map((section) => {
            const sites = section.sites.filter(filters.matches);
            const emptyFavorites = section.id === 'favorites' && !sites.length && !filters.active;
            return (
              <section
                key={section.id}
                id={section.id}
                className={`directory-section directory-section--${section.id}${emptyFavorites ? ' directory-section--empty-favorites' : ''}`}
                aria-labelledby={`${section.id}-title`}
              >
                <header className="section-heading">
                  <div>
                    <span className="section-number">{section.number}</span>
                    <h2 id={`${section.id}-title`}>{section.title}</h2>
                    <span className="section-count">
                      {sites.length.toString().padStart(2, '0')}
                    </span>
                  </div>
                  {section.id === 'favorites' && (
                    <div className="section-tools">
                      <span className="section-hint">此浏览器专属</span>
                      <NavigationBackupControl
                        preferences={preferences}
                        catalog={catalog.sites}
                        onImport={navigation.importBackup}
                      />
                    </div>
                  )}
                </header>
                {sites.length ? (
                  <div className="website-grid">
                    {sites.map((site) => (
                      <WebsiteCard
                        key={site.id}
                        site={site}
                        size={preferences.size}
                        favorite={preferences.favorites.includes(site.id)}
                        onFavorite={() => navigation.toggleFavorite(site.id)}
                        onRemove={site.custom ? () => setRemoving(site) : undefined}
                        onVisit={site.custom ? undefined : () => trackSiteClick(site.id)}
                      />
                    ))}
                  </div>
                ) : emptyFavorites ? (
                  <p className="empty-favorites-hint">点击卡片星标，将常用网站收在这里。</p>
                ) : (
                  <div className="empty-directory">
                    {section.id === 'favorites' && <NavigationIcon name="star" />}
                    <p>{filters.active ? '没有找到匹配的网站。' : section.empty}</p>
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <Guestbook />
        <footer className="navigation-footer">
          <span>
            Poe2.page <span className="footer-divider">/</span> 非官方玩家导航
          </span>
          <a
            className="owner-channel"
            href="https://space.bilibili.com/143541859"
            target="_blank"
            rel="noopener noreferrer"
          >
            <NavigationIcon name="video" />
            站长的 B 站<NavigationIcon name="arrow" />
          </a>
        </footer>
      </main>
      {dialog === 'add' && (
        <AddWebsiteDialog onClose={() => setDialog(null)} onAdd={navigation.addWebsite} />
      )}
      {removing && (
        <NavigationDialog title="删除个人网站" onClose={() => setRemoving(null)}>
          <p className="delete-message">
            从此浏览器删除「{removing.title}」？提交给站长的记录不会同时删除。
          </p>
          <div className="dialog-footer">
            <button className="quiet-button" onClick={() => setRemoving(null)}>
              取消
            </button>
            <button
              className="primary-button"
              onClick={() => {
                navigation.removeWebsite(removing.id);
                setRemoving(null);
              }}
            >
              确认删除
            </button>
          </div>
        </NavigationDialog>
      )}
    </>
  );
}
