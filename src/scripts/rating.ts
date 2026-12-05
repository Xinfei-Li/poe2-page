export interface EditorialRating {
  note: string;
  fit?: number;
  reliability?: number;
  ease?: number;
}

export const ratingDimensions = [
  {
    key: 'fit',
    shortLabel: '用途',
    label: '用途匹配度',
    weight: 40,
    levels: [
      '入口已确认无法完成任务',
      '仅提供线索',
      '能完成部分步骤',
      '覆盖主要任务',
      '从定位到结果覆盖完整任务',
    ],
  },
  {
    key: 'reliability',
    shortLabel: '可信度',
    label: '资料或功能可信度',
    weight: 40,
    levels: [
      '已有明确错误',
      '可核对内容存在冲突',
      '可识别整理者或发布社区',
      '可追溯具体数据来源、方法或源码',
      '发布者是一手权威或可独立复核结果',
    ],
  },
  {
    key: 'ease',
    shortLabel: '便利度',
    label: '使用便利度',
    weight: 20,
    levels: [
      '已确认入口受阻',
      '需安装并配置或依赖额外访问条件',
      '需安装或切换入口',
      '专用网页直接进入',
      '网页直达并有搜索、筛选或清单辅助',
    ],
  },
] as const;

export function validLevel(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5;
}

export function ratingScore(r?: EditorialRating): number | null {
  if (!r?.note?.trim()) return null;
  let total = 0;
  for (const { key, weight } of ratingDimensions) {
    const value = r[key];
    if (!validLevel(value)) return null;
    total += value * weight;
  }
  return total / 100;
}

export function ratingLabel(r?: EditorialRating) {
  const score = ratingScore(r);
  return score === null ? '待核验' : score.toFixed(1) + ' / 5';
}
export const ratingDisclaimer = '编辑评分，仅供参考。';
export function ratingExplanation(r?: EditorialRating) {
  const score = ratingScore(r);
  if (score === null) return '待核验：' + (r?.note?.trim() || defaultRatingNote);
  const terms = ratingDimensions.map(
    ({ key, shortLabel, weight }) => `${shortLabel} ${r![key]}×${weight}%`,
  );
  return terms.join(' + ') + ' = ' + score.toFixed(1);
}

export function ratingBreakdown(r?: EditorialRating) {
  return ratingScore(r) === null
    ? ''
    : ratingDimensions.map(({ key, label }) => label + ' ' + r![key]).join(' · ');
}
export const defaultRatingNote = '尚缺针对该站点用途、来源与使用步骤的编辑核验。';
