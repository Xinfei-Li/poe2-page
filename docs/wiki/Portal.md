# xinfei.li 独立入口

本页说明 `xinfei.li` 入口页维护方式。预览地址为 [preview.poe2.page/xinfei/](https://preview.poe2.page/xinfei/)；正式 `poe2.page/xinfei/` 返回 404。

## 当前入口

| 按钮      | 固定目标                                     | 承载 Worker                     |
| --------- | -------------------------------------------- | ------------------------------- |
| PoE2.page | <https://poe2.page/>                         | `poe2-page`                     |
| 市集存档  | <https://poe2.page/market/>                  | `poe2-market`（独立仓）         |
| 异界天赋  | <https://poe2.page/atlas/>                   | `poe2-atlas`（独立仓）          |
| 开荒指南  | <https://poe2.page/poe2_leveling_guide.html> | `poe2-leveling-guide`（独立仓） |

页面为纯静态四按钮入口，不加载 JavaScript，没有登录、统计上报或数据写入；三个自建工具由方案 A 独立 Worker 挂载于同域名路径。

## 维护与验收

- `apps/portal/links.ts`：固定目标与名称。
- `apps/portal/page.ts`：HTML 视图，无内联脚本或样式。
- `apps/portal/styles.css`：布局与样式。
- `apps/portal/worker.ts`：入口响应与只读方法；根 `worker.ts` 按主机及预览环境分流。
- `scripts/assemble.mjs`：把样式复制到 `dist/portal-assets/portal.css`。

线上入口只读检查使用 `npm run smoke:portal -- https://preview.poe2.page/xinfei/` 或 `https://xinfei.li/`；主站检查执行 `npm run smoke`。
