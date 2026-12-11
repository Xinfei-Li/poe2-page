import { primaryPurposeFor, topicGroups } from './purposes.ts';

Object.assign(window, {
  primaryPurposeFor,
  sitePurposeGroups: topicGroups,
  groupSitePurposes(groups: { name: string; entries: unknown[] }[]) {
    return topicGroups.flatMap((purpose) => {
      const group = groups.find((group) => group.name === purpose.key);
      return group ? [{ ...group, name: purpose.label }] : [];
    });
  },
});
