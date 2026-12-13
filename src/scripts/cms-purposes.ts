import { primaryPurposeFor, topicGroups } from './purposes.ts';
import { isBanRiskSite } from './ban-risk.ts';

Object.assign(window, {
  primaryPurposeFor,
  isBanRiskSite,
  sitePurposeGroups: topicGroups,
  groupSitePurposes(groups: { name: string; entries: unknown[] }[]) {
    return topicGroups.flatMap((purpose) => {
      const group = groups.find((group) => group.name === purpose.key);
      return group ? [{ ...group, name: purpose.label }] : [];
    });
  },
});
