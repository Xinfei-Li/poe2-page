import { primaryPurposeFor, topicGroups } from './purposes.ts';
import { ratingScore } from './rating.ts';

Object.assign(window, {
  primaryPurposeFor,
  siteRatingScore: ratingScore,
  sitePurposeGroups: topicGroups,
  groupSitePurposes(groups: { name: string; entries: unknown[] }[]) {
    return topicGroups.flatMap((purpose) => {
      const group = groups.find((group) => group.name === purpose.key);
      return group ? [{ ...group, name: purpose.label }] : [];
    });
  },
});
