import { useState } from 'react';
import { Compass } from '../components/artwork/Compass';
import { AddWebsiteDialog } from '../components/AddWebsiteDialog';
import { NavigationDialog } from '../components/NavigationDialog';
import { NavigationIcon } from '../components/NavigationIcon';
import { NavigationSettings } from '../components/NavigationSettings';
import { WebsiteCard } from '../components/WebsiteCard';
import { commonWebsites, toolWebsites, websiteCatalog } from '../data/navigation';
import { useNavigation } from '../hooks/useNavigation';
import type { Website } from '../lib/navigation';

export default function Home() {
  const navigation = useNavigation(websiteCatalog);
  const { preferences, notice } = navigation;
  const [dialog, setDialog] = useState<'add' | 'settings' | null>(null);
  const [removing, setRemoving] = useState<Website | null>(null);
  const [search, setSearch] = useState('');
  const allWebsites = [...websiteCatalog, ...preferences.websites];
  const favorites = preferences.favorites.flatMap(
    (id) => allWebsites.find((site) => site.id === id) ?? [],
  );
  const matches = (site: Website) =>
    `${site.title} ${site.description} ${site.url} ${site.category}`
      .toLowerCase()
      .includes(search.trim().toLowerCase());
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
        </nav>
        <div className="header-actions">
          <button
            className="quiet-button settings-trigger"
            onClick={() => setDialog('settings')}
            aria-label="显示设置"
          >
            <NavigationIcon name="settings" />
            <span>设置</span>
          </button>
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
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        {notice && (
          <div className="navigation-notice" role="status">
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
        {sections.map((section) => {
          const sites = section.sites.filter(matches);
          return (
            <section
              key={section.id}
              id={section.id}
              className={`directory-section directory-section--${section.id}`}
              aria-labelledby={`${section.id}-title`}
            >
              <header className="section-heading">
                <div>
                  <span className="section-number">{section.number}</span>
                  <h2 id={`${section.id}-title`}>{section.title}</h2>
                  <span className="section-count">{sites.length.toString().padStart(2, '0')}</span>
                </div>
                {section.id === 'favorites' && <span className="section-hint">此浏览器专属</span>}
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
                    />
                  ))}
                </div>
              ) : (
                <div className="empty-directory">
                  {section.id === 'favorites' && <NavigationIcon name="star" />}
                  <p>{search ? '没有找到匹配的网站。' : section.empty}</p>
                  {section.id === 'favorites' && !search && (
                    <button className="text-button" onClick={() => setDialog('add')}>
                      添加我的网站 <span>＋</span>
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
        <footer className="navigation-footer">
          <span>
            Poe2.page <span className="footer-divider">/</span> 非官方玩家导航
          </span>
          <div>
            <a
              href="https://github.com/domistae/poe2-leveling"
              target="_blank"
              rel="noopener noreferrer"
            >
              攻略 © domistae · MIT
            </a>
            <a href="/market/navigation-admin">站长后台</a>
          </div>
        </footer>
      </main>
      {dialog === 'add' && (
        <AddWebsiteDialog onClose={() => setDialog(null)} onAdd={navigation.addWebsite} />
      )}
      {dialog === 'settings' && (
        <NavigationSettings
          size={preferences.size}
          onSize={navigation.setSize}
          onClose={() => setDialog(null)}
          pending={preferences.websites.filter((site) => site.submissionPending).length}
          sending={navigation.sending}
          onRetry={navigation.retrySubmissions}
        />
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
