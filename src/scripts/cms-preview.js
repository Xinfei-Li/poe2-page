import { renderCardHtml } from './card-view.ts';
import { ratingScore } from './rating.ts';

window.siteRatingScore = ratingScore;

CMS.registerPreviewStyle('/admin/vendor/home.css');
CMS.registerPreviewStyle(
  'body { padding: 24px; } .website-card { max-width: 480px; margin: auto; pointer-events: none; }',
  { raw: true },
);
CMS.registerPreviewTemplate('sites', ({ entry }) => {
  const draft = entry.get('data').toJS();
  const site = { id: '', title: '', mark: '', language: 'zh-Hans', ...draft };
  site.url = /^https?:\/\//i.test(draft.url) ? draft.url : '';
  return CMS.React.createElement('div', {
    'data-card-size': 'large',
    inert: true,
    dangerouslySetInnerHTML: { __html: renderCardHtml(site, false) },
  });
});
