# 正式发布

## 环境与技术栈

| 环境 | 分支   | Worker      | 运行时 / 适配器                                           | 网址                           |
| ---- | ------ | ----------- | --------------------------------------------------------- | ------------------------------ |
| 正式 | `main` | `poe2-page` | Astro `^7.4.13` + `@astrojs/cloudflare ^14.4.9` + Node 24 | [poe2.page](https://poe2.page) |

- 项目采用**单正式环境**发布（`preview_urls: false`，不建云端 `preview` 环境），日常开发通过本地 `astro check`、单测、`astro build`、`wrangler deploy --dry-run` 与本地 Worker 烟雾验证，正式上线后配合 Cloudflare Workers 版本回退（`wrangler rollback`）保障恢复能力。
- 主站 `poe2-page` **仅绑定 `poe2.page`**，不绑定无关域名。`src/server/edge-router.ts` 仅放行该主域名及本地开发的 `localhost`、`127.0.0.1`、IPv6 回环地址，其余 Host 一律返回 404。通过 Worker 路由边界后，未匹配到 Astro 路由的页面和资产由 Astro 返回 404。
- 2026-12-10 已移除指向三个归档子站（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`）的全部 25 条 Cloudflare Worker 路由，子站与 `poe2.page` 解绑，不再有其他 Worker 接管主站的任何路径；`src/server/edge-router.ts` 保留对 `/market/*`、`/_market/*`、`/atlas/*` 与 `/poe2_*_(guide|codex).html` 的 404 隔离，线上与本地行为一致。`/og-image.png` 已由主站静态资源提供。
- 旧 D1 数据库 `poe2-market`（`78a33a77-81a0-4e68-a861-ff3552dbacf3`）**原样保留在 Cloudflare 账号中，不删除任何表或数据**；主站切换至 Git/Sveltia CMS 真相源（`src/data/sites.json`）后，`poe2-page` Worker 不再绑定该 D1。

国内提速实验已结束并拆除：仓库不再配置测试域 Route 或额外 Host 放行，`workers_dev: false` 关闭未使用的 Worker 开发子域入口；CI、E2E 和本地 smoke 继续使用回环地址。线上遗留路由与自定义主机名的清理另行执行，本仓库不通过脚本修改这些资源。

## 数据迁移与校验（幂等）

旧目录 API `/api/navigation/catalog` 已退役并返回 `404`。重现历史迁移时，显式传入之前保存的完整目录快照 `.local/legacy-navigation-catalog.json`，其顶层为含 `sites` 数组的对象。若使用已获准取得的 D1 只读导出，改用 `--d1-overrides`，只传入 `navigation_site_overrides` 的 `id`、`data_json`、`deleted`，并用 `--seed-json` 指定对应的历史基础目录。脚本拒绝含隐私、反馈或会话字段的输入。

```sh
# 校验本地快照并预览迁移摘要（不落盘）
node --experimental-strip-types scripts/migrate-navigation.mjs --live-json .local/legacy-navigation-catalog.json --dry-run

# 生成供比对的本地目录文件（含 schemaVersion、categories 和 sites）
node --experimental-strip-types scripts/migrate-navigation.mjs --live-json .local/legacy-navigation-catalog.json --out .local/navigation-import.json
```

脚本按区块、`position` 和 `id` 排列结果。比对内容及顺序并确认已保留最新站长编辑后，省略 `--out` 可将站点数组写入工作树的 `src/data/sites.json`。目录元数据仍在 `src/data/navigation.json`。日常编辑使用 CMS。

```sh
# 校验 sites.json、navigation.json、site-config.json（结构、唯一性、取值与隐私边界）
node --experimental-strip-types scripts/validate-navigation.mjs
```

### 构建前数据校验

后台保存直接提交 `main`，随后由 Cloudflare Workers Builds 构建并发布。构建通过 `npm run build` 进行：`prebuild` 首先运行上面的校验脚本，`astro.config.mjs` 的 `astro:build:start` 钩子再校验一次，直接执行 `astro build` 也不会跳过。任一文件无效都会让构建失败，Workers Builds 不会发布该版本，线上保留上一版。GitHub Actions 的 `Validate website` 只负责报告，不能阻止部署。

### 每周死链检查

`.github/workflows/link-check.yml` 在每周一 00:00 UTC 运行，也可手动触发。它执行 `node scripts/check-links.mjs`：先发 HEAD，失败再 GET；超时 15 秒，并发 6；User-Agent 只标明项目仓库。结果更新到固定 issue「死链周报」，不存在时新建，已关闭则重新打开。链接问题和 issue 更新失败都不会让工作流失败，也不会修改数据。本地预览可运行 `node scripts/check-links.mjs`，结果直接输出到终端。

## 必需的线上配置（本机执行，请勿在聊天中发送任何密钥）

配置缺失时 `/api/cms/*` 按 fail-closed 返回 `503`，后台无法远程登录，但首页不受影响：

1. **Sveltia CMS GitHub OAuth（`/api/cms/auth` + `/api/cms/callback`）**
   - 在 GitHub 创建 OAuth App：
     - Homepage URL：`https://poe2.page`
     - Authorization callback URL（固定）：`https://poe2.page/api/cms/callback`
   - 仅允许对 `Xinfei-Li/poe2-page` 具备 `push` / `maintain` / `admin` 权限的 GitHub 账号完成登录。
   - 在本机终端写入 Cloudflare Worker Secrets（严禁写入前端静态文件或提交 Git）：
     ```sh
     npx wrangler secret put GITHUB_OAUTH_CLIENT_ID
     npx wrangler secret put GITHUB_OAUTH_CLIENT_SECRET
     # 可选独立签名密钥（未设时由 GITHUB_OAUTH_CLIENT_SECRET 经域隔离派生）
     npx wrangler secret put CMS_OAUTH_COOKIE_SECRET
     ```
2. **轻量监控（不新建仪表盘或监控 D1）**
   - 服务端请求与错误日志：已通过 `wrangler.json` 开启 `"observability": { "enabled": true }`，直接在 Cloudflare Dashboard → Workers & Pages → `poe2-page` → **Observability** 查看。
   - 前端访问统计：直接在 Cloudflare Dashboard 为 `poe2.page` 启用 **Web Analytics**。

## 发布前检查与线上只读验收

```sh
node --experimental-strip-types scripts/validate-navigation.mjs
npm run format:check
npm run check
npm run test:e2e
npx wrangler deploy --dry-run
node scripts/smoke.mjs https://poe2.page
```

线上只读检查仅发送 `GET`，不执行页面脚本、不登录。本站没有访客写入接口（原留言板与私密联系表单已退役，联系方式改为静态展示）。

`smoke.mjs` 对归档路径 `/market/`、`/_market/`、`/atlas/`、`/poe2_leveling_guide.html`、`/poe2_crafting_codex.html` 在线上和本地均要求 404 与精确的 `Not found` 响应体，不接受重定向、首页回退或其他 Worker 页面内容；其余页面、资源、OAuth 与退役接口检查见 [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance) 的「只读线上冒烟检查」。

## 回退

`src/data/sites.json` 保存站点数组、编辑顺序和逐站推荐档位 `tier`，`src/data/navigation.json` 保存目录版本和分类元数据。合并迁移前，用最新主分支目录逐字段核对两个文件的组合结果。回退时如果站长已有新编辑，先从最新提交组合这两个文件，再随旧版读取层和 CMS 配置一起回退，以保留迁移后的收录及排序。

在 Cloudflare Deployments 回退到已验证版本，或执行 `npx wrangler rollback` / `git revert`。`poe2-market` D1 数据库保持原样不受回退影响。
