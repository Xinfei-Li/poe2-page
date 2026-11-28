import test from 'node:test';
import assert from 'node:assert/strict';
import { cardSummary } from '../apps/home/src/features/directory/lib/card-information.ts';

test('medium cards promote actual usage requirements over a generic topic', () => {
  assert.deepEqual(
    cardSummary({
      serverScope: 'global',
      topics: ['economy', 'tools'],
      features: ['物品快捷查价', '需安装桌面程序', '国服支持未确认'],
    }),
    { scope: '国际服', detail: '需安装桌面程序' },
  );
  assert.equal(
    cardSummary({ serverScope: 'china', topics: ['economy'], features: ['进入后选择 POE2'] })
      .detail,
    '进入后选择 POE2',
  );
  assert.equal(
    cardSummary({ topics: ['tools'], features: ['制作模拟', '测试版，核对游戏版本'] }).detail,
    '测试版，核对游戏版本',
  );
});

test('summary does not invent a requirement and distinguishes personal unclassified fields', () => {
  assert.deepEqual(cardSummary({ serverScope: 'universal', topics: ['database'] }), {
    scope: '通用',
    detail: '资料查询',
  });
  assert.deepEqual(cardSummary({ custom: true }), {
    scope: '区服未分类',
    detail: '用途未分类',
  });
  assert.deepEqual(cardSummary({ serverScope: 'unknown' }), {
    scope: '待核实',
    detail: undefined,
  });
});
