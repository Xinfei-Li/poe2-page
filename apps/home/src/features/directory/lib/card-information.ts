import type { Website } from '../../../types/navigation.ts';
import { serverScopeLabels, topicLabels } from '../../../../shared/navigation-taxonomy.ts';

// Promote an existing usage requirement; do not infer requirements from the website's name.
const usageRequirement = /需安装|桌面程序|离线配装|测试版|选择\s*poe2/i;

export function cardSummary(site: Website): { scope: string; detail: string | undefined } {
  const scope =
    site.custom && (!site.serverScope || site.serverScope === 'unknown')
      ? '区服未分类'
      : serverScopeLabels[site.serverScope ?? 'unknown'];
  const detail =
    site.features?.find((feature) => usageRequirement.test(feature)) ??
    (site.topics?.[0] ? topicLabels[site.topics[0]] : site.custom ? '用途未分类' : undefined);
  return { scope, detail };
}
