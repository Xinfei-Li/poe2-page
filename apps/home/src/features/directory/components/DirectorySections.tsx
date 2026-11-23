import { NavigationIcon } from '../../../components/NavigationIcon';
import { NavigationBackupControl } from '../../personal-navigation/components/NavigationBackupControl';
import { trackSiteClick } from '../../analytics/lib/navigation-analytics';
import { WebsiteCard } from './WebsiteCard';
import type { HomeDirectoryController } from '../hooks/useHomeDirectory';

export function DirectorySections({ directory }: { directory: HomeDirectoryController }) {
  const { sections, filters, preferences, catalog, navigation, setRemoving } = directory;
  return (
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
                <span className="section-count">{sites.length.toString().padStart(2, '0')}</span>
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
  );
}
