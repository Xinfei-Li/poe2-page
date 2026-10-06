import {
  languageLabels,
  languageNames,
  siteDomain,
  type CardSize,
  type Website,
} from '../lib/navigation';
import { NavigationIcon } from './NavigationIcon';

export function WebsiteCard({
  site,
  size,
  favorite,
  onFavorite,
  onRemove,
}: {
  site: Website;
  size: CardSize;
  favorite: boolean;
  onFavorite: () => void;
  onRemove?: () => void;
}) {
  const external = !site.url.startsWith('/');
  return (
    <article
      className={`website-card ${site.custom ? 'website-card--custom' : ''}`}
      data-site-id={site.id}
    >
      <span
        className="language-badge"
        title={languageNames[site.language]}
        aria-label={`网站语言：${languageNames[site.language]}`}
      >
        {languageLabels[site.language]}
      </span>
      <a
        className="website-link"
        href={site.url}
        aria-label={site.title}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        <span className="website-mark" aria-hidden="true">
          {site.mark}
        </span>
        <div className="website-copy">
          <h3 title={site.title}>{site.title}</h3>
          {size !== 'small' && (
            <>
              <p className="website-description">{site.description || '我的个人网站'}</p>
              <span className="website-domain">
                {siteDomain(site.url)}
                {external && <NavigationIcon name="arrow" />}
              </span>
            </>
          )}
          {size === 'large' && <span className="website-category">{site.category}</span>}
        </div>
      </a>
      <div className="website-actions">
        <button
          className={`icon-button favorite-button ${favorite ? 'is-favorite' : ''}`}
          aria-label={`${favorite ? '取消最爱' : '设为最爱'}：${site.title}`}
          aria-pressed={favorite}
          onClick={onFavorite}
        >
          <NavigationIcon name="star" />
        </button>
        {onRemove && (
          <button
            className="icon-button remove-button"
            aria-label={`删除个人网站：${site.title}`}
            onClick={onRemove}
          >
            <NavigationIcon name="trash" />
          </button>
        )}
      </div>
    </article>
  );
}
