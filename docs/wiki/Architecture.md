# 架构导览

本页面向维护者说明 `poe2-page` 的目录分工与修改入口，完整契约见 [docs/architecture.md](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/architecture.md)。

项目采用 Astro 7 + TypeScript、零框架的原生客户端脚本、Sveltia CMS（GitHub OAuth）与 Cloudflare Workers（`@astrojs/cloudflare`）。公共目录保存在 Git 中，没有数据库；原「市集存档」「异界天赋」「开荒指南」（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`）已归档并与 `poe2.page` 解绑，主站对这些旧路径统一返回 404，不再有其他 Worker 接管 `poe2.page` 的任何路径。

## 模块与入口

| 模块                       | 位置                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 目录数据                   | `src/data/sites.json`（站点、顺序与推荐档位）、`src/data/navigation.json`（目录版本与分类）                                |
| 站点公开配置               | `src/data/site-config.json`（联系方式、监控入口）                                                                          |
| 首页                       | `src/pages/index.astro` 与 `src/components/*.astro`                                                                        |
| 客户端脚本与共用规则       | `src/scripts/`（筛选、用途分组、推荐档位、本地偏好 `poe2.page.navigation.v1`）                                             |
| 样式                       | `src/styles/home.css`                                                                                                      |
| CMS OAuth 路由             | `src/pages/api/cms/auth.ts`、`src/pages/api/cms/callback.ts`                                                               |
| Worker 入口、域名边界      | `src/server/worker.ts`、`src/server/edge-router.ts`                                                                        |
| 目录 Schema 与校验         | `src/server/navigation-schema.ts`、`src/server/site-config-schema.ts`、`scripts/validate-navigation.mjs`（构建前自动执行） |
| 每周死链检查               | `scripts/check-links.mjs`、`.github/workflows/link-check.yml`                                                              |
| Sveltia CMS 编辑器与适配器 | `public/admin/`；构建前由 `scripts/prepare-cms.mjs` 复制并修补供应商包                                                     |
| 部署配置                   | 根目录 `wrangler.json`（唯一生产 Worker 配置）                                                                             |

`src/server/worker.ts` 先经 `edge-router.ts` 校验 Host，并对归档工具路径 `/market/*`、`/_market/*`、`/atlas/*` 和旧攻略 `/poe2_*_(guide|codex).html` 返回 `404`。其余请求交给 Astro 处理静态资产与 `/api/cms/*`，其他无对应路由的退役页面、资产及 API（如 `/xinfei/`、`/portal-assets/` 和 `/api/contact`）也返回 `404`。

## 修改提示

- 首页用途分组、默认六项和兼容预填统一在 `src/scripts/purposes.ts`，首页、客户端与 CMS 适配器共用，不要各自复制规则。
- `scripts/prepare-cms.mjs` 用 SHA-256 锁定 Sveltia CMS 5.6.2 的供应商包，再做少量字符串补丁。升级 CMS 时哈希校验会失败，需要逐项核对补丁仍然成立。
- 不直接编辑 `dist` 或 `public/admin/vendor`，两者都是构建产物。
