# xinfei.li 独立入口

`xinfei.li` 四按钮入口已独立拆分为单独仓库与独立 Cloudflare Worker，不再由 `poe2-page` 承载或绑定域名：

- **独立仓库**：`Xinfei-Li/xinfei-portal`
- **独立 Worker**：`xinfei-portal`（独占 `xinfei.li` 自定义域）
- **`poe2-page` 域名边界**：`wrangler.json` 仅绑定 `poe2.page`；`src/server/edge-router.ts` 对 `xinfei.li`、未知 Host、`/xinfei/*` 与 `/portal-assets/*` 均返回 404，防止主站重绑或误渲染独立入口页。

## 固定四按钮目标

| 按钮      | 固定目标                                     | 承载 Worker                     |
| --------- | -------------------------------------------- | ------------------------------- |
| PoE2.page | <https://poe2.page/>                         | `poe2-page`                     |
| 市集存档  | <https://poe2.page/market/>                  | `poe2-market`（独立仓）         |
| 异界天赋  | <https://poe2.page/atlas/>                   | `poe2-atlas`（独立仓）          |
| 开荒指南  | <https://poe2.page/poe2_leveling_guide.html> | `poe2-leveling-guide`（独立仓） |
