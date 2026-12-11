/**
 * Editorial review attached to a site. `note` is the one-line comment shown in the tier
 * hint. The legacy 1–5 levels are kept in the data for now but no longer displayed,
 * scored or edited; the schema still validates them when present.
 */
export interface EditorialRating {
  note: string;
  fit?: number;
  reliability?: number;
  ease?: number;
}

export const legacyRatingKeys = ['fit', 'reliability', 'ease'] as const;

export function validLevel(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5;
}
