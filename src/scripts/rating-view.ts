import { escapeHtml } from './html.ts';
import {
  ratingDimensions,
  ratingScore,
  defaultRatingNote,
  type EditorialRating,
} from './rating.ts';

export function renderRating(rating?: EditorialRating): string {
  const score = ratingScore(rating);
  let hint = escapeHtml(rating?.note?.trim() || defaultRatingNote);
  let face = '';
  let description = hint;
  if (score !== null && rating) {
    const mood = (score - 2) / 8;
    const end = 16 - 2 * mood;
    face = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8.5 8.9v.6m7-.6v.6M7 ${end}Q12 ${10 + 10 * mood} 17 ${end}"/></svg>`;
    description = ratingDimensions
      .map(({ key, shortLabel }) => shortLabel + ' ' + rating[key] + ' 星')
      .join('，');
    hint =
      ratingDimensions
        .map(({ key, shortLabel }) => {
          const level = rating[key]!;
          return `<span class="rating-row">${shortLabel}<span class="rating-stars">${'★'.repeat(level)}${'☆'.repeat(5 - level)}</span></span>`;
        })
        .join('') +
      '<span class="rating-note">' +
      escapeHtml(rating.note) +
      '</span>';
  }
  const label = score ?? '待核验';
  return `<button type="button" class="site-rating" aria-label="编辑评分 ${label}" aria-description="${description}">${face}${label}<span class="rating-hint" role="tooltip">${hint}</span></button>`;
}
