# Astro + Sveltia CMS 后端与数据契约说明

本文档记录 `poe2-page` 迁移至 Astro + Sveltia CMS 后的核心数据映射、API 契约、域名边界、版本兼容核实及待补齐配置。

## 1. 官方版本兼容核实

已通过 npm 官方元数据与 Astro / Cloudflare 官方文档核实，且与前端冻结交付一致（本地及 CI 均为 Node 24）：

- `astro`: `^7.4.13`（`engines.node >= 22.23.4`）
- `@astrojs/cloudflare`: `^14.4.9`（`peerDependencies: astro ^7.4.0, wrangler ^4.125.0`）
- `wrangler`: `^4.166.0`
- Sveltia CMS: `5.6.2`（`package.json`）
- 自定义 Worker 入口：Astro 6/7 已移除 `astro.config.*` 中的 `workerEntryPoint`，改为在 `wrangler.json` 指定 `"main": "./src/server/worker.ts"`，并在入口中调用 `@astrojs/cloudflare/handler` 的 `handle(request, env, ctx)`；`assets.run_worker_first: true` 确保域名边界与 Scheme A 隔离路由优先经 Worker 分发。
- 运行时绑定读取：通过 `src/server/edge-router.ts` 与 `src/server/cloudflare-env.ts` 的 `AsyncLocalStorage` 按请求注入 Cloudflare Worker `env`（规避 Astro v6/v7 `locals.runtime.env` getter 抛错），并在 `src/server/worker.ts` 静态引入 `cloudflare:email` `EmailMessage`。

## 2. 域名与路由边界

- **主站仅绑定 `poe2.page`**：`wrangler.json` 仅声明 `poe2.page` 自定义域，`preview_urls: false`，无 preview 环境。
- **`xinfei.li` 独立剥离**：`xinfei.li` 已交由独立仓 `Xinfei-Li/xinfei-portal` 与独立 Worker `xinfei-portal` 托管；本站已移除 `src/server/portal.ts`、`public/portal-assets/portal.css`、`scripts/smoke-portal.mjs` 及 `wrangler.json` 中 `xinfei.li` 绑定。`src/server/edge-router.ts` 对 `xinfei.li`、未知 Host、`/xinfei/*` 与 `/portal-assets/*` 一律返回 `404`。
- **Scheme A 工具隔离保留**：`/market/*`、`/_market/*`、`/atlas/*` 与 `/poe2_*_(guide|codex).html` 在 `poe2-page` Worker 内保持 `404`（线上由三个独立工具 Worker Routes 接管）。

## 3. `src/data/sites.json` 数据映射与兼容性

站点文件为顶层数组。`src/data/navigation.json` 保存分类、推荐标注与版本。读取层 `src/data/catalog.ts` 组合出的目录格式：`{ "schemaVersion": 1, "categories": [...], "sites": [...] }`

- **保留全部现有 `CatalogSite` 字段与稳定 ID**：
  - `id`（稳定 ID，与 `localStorage` 收藏完全兼容）
  - `title`、`url`、`description`、`language`（`'zh-Hant' | 'zh-Hans' | 'en' | 'all'`）、`category`（卡片角标文案）、`mark`
  - 可选字段：`authorLabel`、`features`、`artwork`（`'trade' | 'atlas' | 'leveling' | 'regex'`）、`serverScope`（`'global' | 'china' | 'universal' | 'unknown'`）、`topics`（`SiteTopic[]`）
  - 排布与可见性：`section`（`'websites' | 'tools'`）、`position`（非负整数排序键）、`hidden`（布尔值）
- **`categories` 映射（16 项，与 `public/admin/config.yml` 及 `src/scripts/types.ts` 完全对齐）**：
  - 每项结构：`{ "id": string, "name": string, "order": number }`
- **个人导航 `localStorage` 与备份契约保持不变**：
  - 存储键：`poe2.page.navigation.v1`
  - 个人备份格式：`format: 'poe2.page.navigation'`, `version: 1`
- **已落盘的线上 D1 覆盖迁移（非默认 seed）**：
  - 线上 `https://poe2.page/api/navigation/catalog` 与只读核查 D1 `navigation_site_overrides` 一致：共 30 个公开有效站点（0 个隐藏公开站点），其中 29 项存在后台排序调整（`poe2db` 位于第 0 位），且 `usagi-deals`（`authorLabel: "作者 · 海绵宝宝爪巴儿"`）、`baicai-workshop`（`serverScope: "universal"`）、`filterblade`（`category: "工具"`）、`craft-of-exile`（`url: "https://www.craftofexile.com/?game=poe2"` + `features`）、`pob2`（`category: "工具"` + `features`）、`guigui-poe2-guide`（`serverScope: "universal"`）均完整保留。
  - 3 个已拆出工具（`tool-trade`、`tool-atlas`、`tool-leveling`）及墓碑记录（`tool-regex`）均已排除；无任何私人反馈、留言、会话或库备份入仓；旧 D1 `poe2-market` 原样留存不删。

## 4. API 路由契约

### Sveltia CMS GitHub OAuth

- `GET /api/cms/auth`：与 `public/admin/config.yml` 完全对齐（`base_url: https://poe2.page`、`auth_endpoint: /api/cms/auth`），固定回调 `https://poe2.page/api/cms/callback`，拒绝开放重定向参数与跨域 Referer；签发随机 `state` + PKCE `S256` 并写入 HMAC 签名 `HttpOnly; Secure; SameSite=Lax; Path=/api/cms/callback` Cookie。
- `GET /api/cms/callback`：单次校验 `state` 与签名 Cookie 并立即清除；附带 `code_verifier` 换取 GitHub token；调用 GitHub Repos API 校验 `permissions.push || permissions.maintain || permissions.admin`（非仓库编辑者返回 403 且绝不回传 token）；成功时以带随机 `nonce` 的严格 CSP 与固定 `targetOrigin` 完成 `postMessage` 握手。

### 私密联系作者表单

- `POST /api/contact`（`Content-Type: application/json`，最大 16 KB，校验同源 `Origin` / `Sec-Fetch-Site`）
- 请求体：`{ category, message, websiteUrl?, websiteName?, replyEmail?, turnstileToken, honeypot? }`
  - `category`: `'bug' | 'share-site' | 'broken-link' | 'suggestion' | 'other'`
  - `message`: 10..4000 字；`share-site` 必填 `websiteName` 与公开 `http(s)` `websiteUrl`；`replyEmail` 可选（防邮件头注入）
- 响应：仅邮件发送接口确认后返回 `200 { "ok": true }`，失败返回 `{ "ok": false, "code", "message" }`，限流返回 `429`（`Retry-After: 60`），缺配置返回 `503`；不保存正文/邮箱/token 日志。

## 5. 测试替换说明

- 公开留言板、旧 D1 后台与原内嵌 `xinfei.li` 入口均已移除或拆仓，对应测试由以下新测试替代并证明新职责：
  - `tests/contact-api.test.mjs` + `tests/contact.test.mjs`：5 分类私密表单、Turnstile、429 限流、固定收件人防中继、邮件头注入防护及 mock 发信；
  - `tests/cms-oauth.test.mjs`：PKCE `S256`、HMAC state Cookie、仓库编辑者鉴权、严格 `postMessage` 握手及缺失配置 fail-closed 503；
  - `tests/navigation-migration.test.mjs` + `tests/navigation-data.test.mjs` + `tests/preferences.test.mjs`：线上覆盖保留、幂等迁移、隐私边界及 `poe2.page.navigation.v1` 存档兼容；
  - `tests/edge-router.test.mjs` + `tests/wrangler.test.mjs` + `tests/smoke.test.mjs`：`poe2.page` 独占域名边界（禁止重绑 `xinfei.li`、未知 host 与退役 `/xinfei/` `/portal-assets/*` `/api/guestbook*` 返回 404）、Scheme A 404 隔离与无 preview 配置。
