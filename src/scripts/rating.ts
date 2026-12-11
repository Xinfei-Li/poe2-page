/**
 * Editorial review attached to a site. `note` is the one-line comment shown in the tier hint.
 */
export interface EditorialRating {
  note: string;
}

/**
 * The retired 1-5 levels (fit, reliability, ease) were removed from the catalog in 2026-12.
 * Old CMS drafts or backups that still carry them stay readable: the schema drops them.
 */
export const retiredRatingKeys = ['fit', 'reliability', 'ease'] as const;
