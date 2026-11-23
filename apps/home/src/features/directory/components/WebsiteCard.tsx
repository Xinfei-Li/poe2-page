import {
  languageLabels,
  languageNames,
  type CardSize,
  type Website,
} from '../../../types/navigation.ts';
import { siteDomain } from '../lib/site-domain.ts';
import { NavigationIcon } from '../../../components/NavigationIcon';
import { WebsiteArtwork } from '../../../components/WebsiteArtwork';
import { TopicIcon } from '../../../components/TopicIcon';
import { topicLabels } from '../../../../shared/navigation-taxonomy.ts';
import { cardSummary } from '../lib/card-information';
import '../../../styles/website-card-accents.css';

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
  const summary = cardSummary(site);
  const features =
    site.features ?? (site.custom ? [languageNames[site.language], '此浏览器的个人网站'] : []);
  return (
    <article
      className={`website-card ${site.custom ? 'website-card--custom' : ''} ${site.artwork && size === 'large' ? 'website-card--illustrated' : ''}`}
      data-site-id={site.id}
      data-topic={site.topics?.[0] ?? 'personal'}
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
          {site.topics?.[0] ? <TopicIcon topic={site.topics[0]} /> : site.mark}
        </span>
        <div className="website-copy">
          <h3 title={site.title}>{site.title}</h3>
          {size !== 'small' && (
            <>
              {(site.description || site.custom) && (
                <p className="website-description">{site.description || '我的个人网站'}</p>
              )}
              {size === 'medium' && (
                <div className="website-taxonomy website-summary" aria-label="使用提示">
                  <span className="website-scope">{summary.scope}</span>
                  {summary.detail && <span>{summary.detail}</span>}
                </div>
              )}
              {site.authorLabel && (
                <span className="website-author">
                  <NavigationIcon name="person" />
                  {site.authorLabel}
                </span>
              )}
              <span className="website-domain">
                {siteDomain(site.url)}
                {external && <NavigationIcon name="arrow" />}
              </span>
            </>
          )}
          {size === 'large' && <span className="website-category">{site.category}</span>}
          {size === 'large' && (site.custom || site.serverScope || site.topics?.length) && (
            <div className="website-taxonomy" aria-label="网站分类">
              <span
                className="website-scope"
                title={
                  site.serverScope === 'universal'
                    ? '不依赖交易区服，资料与工具仍需留意版本差异'
                    : undefined
                }
              >
                {summary.scope}
              </span>
              {site.topics?.map((topic) => (
                <span key={topic}>{topicLabels[topic]}</span>
              ))}
              {site.custom && !site.topics?.length && <span>用途未分类</span>}
            </div>
          )}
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
