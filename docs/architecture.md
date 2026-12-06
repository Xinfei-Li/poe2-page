# 架构与修改入口

## 技术栈与模块边界

采用 Astro 7、TypeScript、零客户端框架原生脚本与 Cloudflare Workers（`@astrojs/cloudflare`），通过 Sveltia CMS + GitHub OAuth 维护静态真相源 `src/data/sites.json`。

原「市集存档」「异界天赋」「开荒指南」已独立拆分为 3 个单独项目（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`），线上采用方案 A 通过 Cloudflare Worker Routes 接管各自原路径；`xinfei.li` 四按钮入口已独立拆分为单独项目 `Xinfei-Li/xinfei-portal`（Worker `xinfei-portal`）。本站 `poe2-page` Worker 仅绑定 `poe2.page`。

## 目录职责

| 路径                        | 职责                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `src/data/sites.json`       | 站点数组唯一真相源，导航元数据在 `src/data/navigation.json`（`schemaVersion: 1`，由 Sveltia CMS / Git 维护） |
| `src/data/site-config.json` | 站点公开联系方式、Turnstile Site Key 与轻量监控入口配置                                                      |
| `src/pages/index.astro`     | 静态预渲染首页，组合导航卡片、筛选与弹窗                                                                     |
| `src/components/`           | 顶栏、页脚、个人导航弹窗、联系作者弹窗组件                                                                   |
| `src/scripts/`              | 轻量原生脚本（筛选、收藏/个人网站/备份 `poe2.page.navigation.v1`、联系表单）                                 |
| `src/pages/api/cms/*`       | Sveltia CMS GitHub OAuth 入口与回调路由                                                                      |
| `src/pages/api/contact.ts`  | 私密联系作者提交接口（Turnstile + 限流 + Cloudflare Email）                                                  |
| `src/server/`               | 自定义 Worker 入口、域名/Scheme A 隔离路由、OAuth/联系表单/Schema 逻辑                                       |
| `public/admin/`             | Sveltia CMS 编辑器与 `config.yml`                                                                            |
| `scripts/`                  | 导航目录幂等迁移、Schema 校验与只读烟雾脚本                                                                  |
| `wrangler.json`             | 唯一生产 Worker 配置（仅绑定 `poe2.page`，`preview_urls: false`）                                            |

## 后端边界与多 Worker 隔离

- `src/server/worker.ts` 作为自定义 Worker 入口，经 `src/server/edge-router.ts` 先执行域名与隔离路由拦截，再通过 `AsyncLocalStorage` 注入 `env` 并交给 `@astrojs/cloudflare/handler`：
  - 非 `poe2.page`（含 `xinfei.li` 与未知 Host，开发用 `*.workers.dev` 与回环地址除外）返回 `404`；
  - 已拆出的 `/market/*`、`/_market/*`、`/atlas/*`、`/poe2_*_(guide|codex).html` 以及退役路径 `/xinfei/*`、`/portal-assets/*` 返回 `404`；
  - 其余路径交给 Astro 处理静态资产与 `/api/cms/*`、`/api/contact` 服务端路由。
- 旧 D1 数据库 `poe2-market` 原样保留在 Cloudflare 账号中，不删除任何数据；`poe2-page` 不再绑定该 D1。

格式由 Prettier 固定，Git 换行使用 LF。依赖由根目录 `package-lock.json` 固定，干净环境使用 `npm ci`。
