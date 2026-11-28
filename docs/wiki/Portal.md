# xinfei.li 独立入口

本页说明 xinfei.li 四按钮入口及原工具兼容约定。用户已于 2026-11-28 批准检查通过后，将入口调整与架构升级一并发布正式站。预览地址为 [preview.poe2.page/xinfei/](https://preview.poe2.page/xinfei/)；最终部署状态、提交 SHA 和验收结果见 [评审与发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review) 及关联 PR。

## 四个按钮

| 按钮      | 固定目标                                     |
| --------- | -------------------------------------------- |
| PoE2.page | <https://poe2.page/>                         |
| 市集存档  | <https://poe2.page/market/>                  |
| 异界天赋  | <https://poe2.page/atlas/>                   |
| 开荒指南  | <https://poe2.page/poe2_leveling_guide.html> |

页面只有四个普通链接，不需要 JavaScript，没有登录、统计上报或数据写入。桌面为两列，手机为单列，支持键盘焦点。预览页保留正式目标，只检查链接属性，不在自动浏览器验收中访问这些线上工具。

## 导航与数据边界

用户明确选择“保留原网址，只移除导航入口”。因此不删除工具页面、后端 API、D1 数据、浏览器收藏或工具存档，也不迁移域名存储。

三个稳定目录 ID `tool-trade`、`tool-atlas`、`tool-leveling` 从公开目录与客户端展示中排除，包括旧缓存和已有收藏。无 JavaScript 的备用链接同步移除；没有其他工具卡片时不显示空工具层。后台保留原记录并标明已从公开导航移除，旧覆盖记录不会把它们重新公开。

`xinfei.li/` 与 `/index.html` 返回入口页，不再直接跳转。其他旧深链接仍保持路径和查询参数跳转到 `poe2.page`，保留旧书签兼容性。`poe2.page` 原工具页面及登录、导航管理 API 不受影响。

## 维护与验收

- `apps/portal/links.ts`：四个固定目标与名称。
- `apps/portal/page.ts`：HTML 视图，无内联脚本或样式。
- `apps/portal/styles.css`：四按钮布局与样式。
- `apps/portal/worker.ts`：入口响应、只读方法和旧深链接兼容；根 `worker.ts` 按主机及预览环境分流。
- `scripts/assemble.mjs`：把样式复制到构建目录，不能直接修改生成的文件。

交互验收仅使用一次性本地 Worker/D1。线上入口检查使用 `npm run smoke:portal -- https://preview.poe2.page/xinfei/`，正式切换后使用 `npm run smoke:portal -- https://xinfei.li/`；只发送 GET，核对无重定向、四个目标和 CSS。导航及原工具继续执行 `npm run smoke`。

没有数据库迁移。回退以发布 PR 的前一已验证提交为准；代码回退不需要清理浏览器存储或重建 D1。
