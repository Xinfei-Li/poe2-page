import {
  languageLabels,
  languageNames,
  siteDomain,
  type CardSize,
  type Website,
} from '../lib/navigation';
import { NavigationIcon } from './NavigationIcon';
import { WebsiteArtwork } from './WebsiteArtwork';

export function WebsiteCard({
  site,
  size,
  favorite,
  onFavorite,
  onRemove,
  onVisit,
}: {
  site: Website;
  size: CardSize;
  favorite: boolean;
  onFavorite: () => void;
  onRemove?: () => void;
  onVisit?: () => void;
}) {
  const external = !site.url.startsWith('/');
  const features =
    site.features ?? (site.custom ? [languageNames[site.language], '此浏览器的个人网站'] : []);
  return (
    <article
      className={`website-card ${site.custom ? 'website-card--custom' : ''} ${site.artwork && size === 'large' ? 'website-card--illustrated' : ''}`}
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
        onClick={onVisit}
        onAuxClick={(event) => {
          if (event.button === 1) onVisit?.();
        }}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        <span className="website-mark" aria-hidden="true">
          {site.mark}
        </span>
        <div className="website-copy">
          <h3 title={site.title}>{site.title}</h3>
          {size !== 'small' && (
            <>
              {(site.description || site.custom) && (
                <p className="website-description">{site.description || '我的个人网站'}</p>
              )}
              {site.authorLabel && <span className="website-author">{site.authorLabel}</span>}
              <span className="website-domain">
                {siteDomain(site.url)}
                {external && <NavigationIcon name="arrow" />}
              </span>
            </>
          )}
          {size === 'large' && <span className="website-category">{site.category}</span>}
          {size === 'large' && features.length > 0 && (
            <ul className="website-features" aria-label="网站功能">
              {features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          )}
        </div>
        {size === 'large' && site.artwork && <WebsiteArtwork kind={site.artwork} />}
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
