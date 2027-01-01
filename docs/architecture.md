# 架构与修改入口

## 技术栈与模块边界

采用 Astro 7、TypeScript、零客户端框架原生脚本与 Cloudflare Workers（`@astrojs/cloudflare`），通过 Sveltia CMS + GitHub OAuth 维护静态真相源 `src/data/sites.json`。

原「市集存档」「异界天赋」「开荒指南」三个独立项目（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`）已归档并与 `poe2.page` 解绑，不再有其他 Worker 接管 `poe2.page` 的任何路径。本站 `poe2-page` Worker 对这些旧路径统一返回 `404`。

## 目录职责

| 路径                        | 职责                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `src/data/sites.json`       | 站点数组唯一真相源，导航元数据在 `src/data/navigation.json`（`schemaVersion: 1`，由 Sveltia CMS / Git 维护） |
| `src/data/site-config.json` | 站点公开联系方式与轻量监控入口配置                                                                           |
| `src/pages/index.astro`     | 静态预渲染首页，组合导航卡片、筛选与弹窗                                                                     |
| `src/components/`           | 顶栏、页脚、目录筛选、联系作者弹窗组件                                                                       |
| `src/scripts/`              | 轻量原生脚本（筛选、用途分组、推荐档位、收藏与卡片尺寸 `poe2.page.navigation.v1`、联系弹窗复制）             |
| `src/pages/api/cms/*`       | Sveltia CMS GitHub OAuth 入口与回调路由                                                                      |
| `src/server/`               | 自定义 Worker 入口、域名与归档路径隔离路由、OAuth 与目录 Schema 逻辑                                         |
| `public/admin/`             | Sveltia CMS 编辑器、`config.yml` 与目录适配脚本（供应商包由 `scripts/prepare-cms.mjs` 构建前生成）           |
| `scripts/`                  | 导航目录幂等迁移、Schema 校验与只读烟雾脚本                                                                  |
| `wrangler.json`             | 唯一生产 Worker 配置（仅绑定 `poe2.page`，`preview_urls: false`）                                            |

## 后端边界与归档路径隔离

- `src/server/worker.ts` 作为自定义 Worker 入口，经 `src/server/edge-router.ts` 先执行域名与隔离路由拦截，再通过 `AsyncLocalStorage` 注入 `env` 并交给 `@astrojs/cloudflare/handler`：
  - 仅放行 `poe2.page` 及本地开发使用的 `localhost`、`127.0.0.1`、IPv6 回环地址；其他 Host 一律返回 `404`，国内提速实验已结束并拆除；
  - 归档子站的 `/market/*`、`/_market/*`、`/atlas/*`、`/poe2_*_(guide|codex).html` 在线上和本地均返回 `404`；
  - 其余路径交给 Astro 处理静态资产与 `/api/cms/*` 服务端路由；所有未知路径（包括已无对应路由的退役页面、资产与 `/api/contact`、`/api/guestbook*`）由 Astro 返回 `404`。
- 旧 D1 数据库 `poe2-market` 原样保留在 Cloudflare 账号中，不删除任何数据；`poe2-page` 不再绑定该 D1。

格式由 Prettier 固定，Git 换行使用 LF。依赖由根目录 `package-lock.json` 固定，干净环境使用 `npm ci`。

## 首页主用途与目录顺序

`src/data/sites.json` 是站点及数组顺序的唯一数据源。可选字段 `primaryPurpose` 使用 `src/scripts/topics.ts` 的六个常规用途及 `ban-risk` key；`src/scripts/purposes.ts` 统一提供兼容预填、分组和默认六项规则，供静态首屏、客户端和构建后的 CMS 适配器使用。`topics` 保留多用途筛选，`homeGroup` 仅保留 `essential`（核心必备），`position` 不参与读取层数组重排；CMS 列表保存排序时将被移动条目的 `position` 同步为目的数组下标。可选字段 `checkedAt`（`YYYY-MM-DD`）记录站长最后核验日期，暂不在页面显示。

`scripts/validate-navigation.mjs` 用 `src/server/navigation-schema.ts` 与 `src/server/site-config-schema.ts` 校验 `sites.json`、`navigation.json`、`site-config.json`。`npm run build` 的 `prebuild` 与 `astro.config.mjs` 的 `astro:build:start` 钩子都会执行它，校验失败即构建失败，Cloudflare Workers Builds 不会发布该提交。

可选字段 `addedAt`（真实日历日期 `YYYY-MM-DD`）表示加入日期，CMS 新增条目默认当天。`src/scripts/site-dates.ts` 共用日期校验、NEW 标记渲染与 `NEW_SITE_DAYS = 14`；加入日计为第 1 天。静态首屏只输出隐藏标记，客户端与 CMS 预览按访问者本地日期计算；首页在本地午夜及重新回到页面时更新，不依赖构建时间。既有目录使用 `2024-12-06` 基准值，后续收录填写实际日期。

字段 `tier` 取 `editor`／`first`／`good`／`backup`（站长推荐／首选／好用／备选，缺省按 `good`），由 `src/scripts/tiers.ts` 统一提供标签、表情和稳定排序 `sortByTier`。`buildDirectorySections` 默认按档位稳定排序公开条目，同档保持数组顺序；`order: 'editor'` 保留原数组顺序。`rating` 只保留 `note`，用作悬停点评。旧的 `fit`、`reliability`、`ease` 和无人读取的 `artwork` 已于 2026-12 从数据、Schema 和 CMS 中删除。旧草稿、旧 D1 导出或本地存档里残留的这些字段仍可读取，Schema 会直接丢弃它们。

`topics` 的 21 个小主题按大类分组定义在 `src/scripts/topics.ts`（每类 2–5 个），数据要求每站 1–3 个且首个属于自身主用途。2026-12 主题重做停用的旧 id 经 `legacyTopicAliases` 换算：`builds` → `build-ref`，`filters` → `filter-preset`，`exchange`／`trends`／`economy` → `currency`，`hideout` → `cosmetics`，`documents` → `mechanics`，`tools` → `toolbox`；本地存档自定义站、CMS 草稿与 D1 覆盖在读取或 Schema 校验时换算并去重，未知 id 仍拒绝。`?topic=` 中的窄义旧 id 选中继任小主题，`builds`／`filters`／`economy`／`documents`／`tools` 选中整个大类。

六个 key 依次为 `trade`（交易与查价）、`character`（角色构筑）、`filters`（过滤器）、`crafting`（做装与工具）、`guides`（攻略资料）、`news`（资讯社区）。缺少主用途时取原 `topics` 中第一个可识别用途，无匹配暂归 `crafting`。旧 key 在读取和 Schema 校验时换算而不报错：`utilities` → `crafting`；`checking` → 该站 `topics` 中第一个落在 `trade`／`filters`／`crafting` 的用途，否则 `trade`；旧标签按下述主题换算后再取所属大类。`poe2.page.navigation.v1` 与 `?topic=` 链接不保存主用途 key，无需迁移。不按档位或历史排序草案迁移，保留原数组顺序。Schema 拒绝其他非法主用途；CMS 格式器对未操作旧条目保留字段缺省状态。CMS 组内搜索排序使用原生数组位置事务，批量移组只更新选中条目的主用途，并在完整目录序列化时校验预期结果。

`ban-risk`（封号风险）排在常规用途末尾，含 `rmt`／`client-mod`／`multibox`。`src/scripts/ban-risk.ts` 共用分类判断、风险文案与 24px 图标；`buildDirectorySections` 与 `matchesWebsite` 在显式开启前排除此类条目（含收藏与个人网站），静态首屏也默认隐藏。风险条目不进入核心必备或推荐档位筛选，不显示推荐档位，外链增加 `nofollow`。CMS 格式器与 Schema 去除残留的 `tier`／`homeGroup`。`poe2.page.navigation.v1` 可选布尔字段 `showBanRisk`、`banRiskWarningDismissed` 默认关闭，原版本、存储键、收藏编号与个人网站不变。
