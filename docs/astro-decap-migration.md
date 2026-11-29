# Astro + Decap CMS 后端与数据契约说明

本文档记录 `poe2-page` 迁移至 Astro + Decap CMS 后的核心数据映射、API 契约、版本兼容核实及待补齐配置。

## 1. 官方版本兼容核实

已通过 npm 官方元数据与 Astro / Cloudflare 官方文档核实，且与前端冻结交付一致（本地及 CI 均为 Node 24）：

- `astro`: `^7.4.13`（`engines.node >= 22.23.4`）
- `@astrojs/cloudflare`: `^14.4.9`（`peerDependencies: astro ^7.4.0, wrangler ^4.125.0`）
- `wrangler`: `^4.166.0`
- Decap CMS: `3.18.0`（`public/admin/index.html`）
- 自定义 Worker 入口：Astro 6/7 已移除 `astro.config.*` 中的 `workerEntryPoint`，改为在 `wrangler.json` 指定 `"main": "./src/server/worker.ts"`，并在入口中调用 `@astrojs/cloudflare/handler` 的 `handle(request, env, ctx)`；`assets.run_worker_first: true` 确保 `xinfei.li` 与 Scheme A 路由优先经 Worker 分发。
- 运行时绑定读取：`src/server/cloudflare-env.ts` 同时兼容 Astro 6/7 原生 `cloudflare:workers` `env` 与 Astro 5 `locals.runtime.env`。

## 2. `src/data/navigation.json` 数据映射与兼容性

目标文件格式：`{ "schemaVersion": 1, "categories": [...], "sites": [...] }`

- **保留全部现有 `CatalogSite` 字段与稳定 ID**：
  - `id`（稳定 ID，与 `localStorage` 收藏完全兼容）
  - `title`、`url`、`description`、`language`（`'zh-Hant' | 'zh-Hans' | 'en' | 'all'`）、`category`（卡片角标文案）、`mark`
  - 可选字段：`authorLabel`、`features`、`artwork`（`'trade' | 'atlas' | 'leveling' | 'regex'`）、`serverScope`（`'global' | 'china' | 'universal' | 'unknown'`）、`topics`（`SiteTopic[]`）
  - 排布与可见性：`section`（`'websites' | 'tools'`）、`position`（非负整数排序键）、`hidden`（布尔值）
- **`categories` 映射（16 项，与 `public/admin/config.yml` 及 `src/scripts/types.ts` 完全对齐）**：
  - 每项结构：`{ "id": string, "name": string, "order": number }`
  - 涵盖全部现有卡片分类标签：`official`（官方）、`trade`（交易）、`database`（数据库）、`wiki`（百科）、`builds`（BD）、`skills`（技能）、`filters`（过滤器）、`tools`（工具）、`online-tools`（在线工具）、`economy`（物价）、`price-check`（查价）、`guides`（攻略）、`documents`（攻略文档）、`community`（社区）、`hideout`（藏身处）、`discounts`（折扣）。
- **个人导航 `localStorage` 与备份契约保持不变**：
  - 存储键：`poe2.page.navigation.v1`
  - 个人备份格式：`format: 'poe2.page.navigation'`, `version: 1`
- **已落盘的线上 D1 覆盖迁移（非默认 seed）**：
  - 线上 `https://poe2.page/api/navigation/catalog` 与只读核查 D1 `navigation_site_overrides` 一致：共 30 个公开有效站点（0 个隐藏公开站点），其中 29 项存在后台排序调整（`poe2db` 位于第 0 位），且 `usagi-deals`（`authorLabel: "作者 · 海绵宝宝爪巴儿"`）、`baicai-workshop`（`serverScope: "universal"`）、`filterblade`（`category: "工具"`）、`craft-of-exile`（`url: "https://www.craftofexile.com/?game=poe2"` + `features`）、`pob2`（`category: "工具"` + `features`）、`guigui-poe2-guide`（`serverScope: "universal"`）均完整保留。
  - 3 个已拆出工具（`tool-trade`、`tool-atlas`、`tool-leveling`）及墓碑记录（`tool-regex`）均已排除，不重回首页目录；无任何私人反馈、留言、会话或库备份入仓。

## 3. API 路由契约

### Decap CMS GitHub OAuth

- `GET /api/cms/auth`
  - 与 `public/admin/config.yml` 完全对齐：`backend.name: github`、`backend.repo: Xinfei-Li/poe2-page`、`backend.branch: main`、`backend.base_url: https://poe2.page`、`backend.auth_endpoint: /api/cms/auth`。
  - 固定回调 `https://poe2.page/api/cms/callback`，拒绝开放重定向参数与跨域 Referer；签发随机 `state` + PKCE `S256` 并写入 HMAC 签名 `HttpOnly; Secure; SameSite=Lax; Path=/api/cms/callback` Cookie。
- `GET /api/cms/callback`
  - 单次校验 `state` 与签名 Cookie 并立即清除；附带 `code_verifier` 换取 GitHub token；调用 GitHub Repos API 校验 `permissions.push || permissions.maintain || permissions.admin`（非仓库编辑者直接返回 403 且绝不回传 token）。
  - 成功时使用带随机 `nonce` 的严格 CSP 与固定 `targetOrigin`（无 `*` 通配符）完成 `authorizing:github` → `authorization:github:success:...` 握手。

### 私密联系作者表单

- `POST /api/contact`（`Content-Type: application/json`，最大 16 KB，校验同源 `Origin` / `Sec-Fetch-Site`）
- 请求体：`{ category, message, websiteUrl?, websiteName?, replyEmail?, turnstileToken, honeypot? }`
  - `category`: `'bug' | 'share-site' | 'broken-link' | 'suggestion' | 'other'`
  - `message`: 10..4000 字
  - `share-site` 必须同时提供 `websiteName` 与公开 `http(s)` `websiteUrl`
  - `replyEmail` 可选（严格单地址防邮件头注入）
- 响应：
  - 仅在邮件发送接口确认成功后返回 `200 { "ok": true }`
  - 失败返回 `{ "ok": false, "code": "...", "message": "..." }`
  - 限流返回 `429`（`Retry-After: 60`）
  - 缺少配置返回 `503`（`CONTACT_NOT_CONFIGURED`）
- 不记录正文、邮箱或 token 日志。

## 4. 旧留言板与 React 测试替换说明

- 公开留言板与旧 D1 后台已按批准方案移除，对应旧 `apps/home/` React/D1 测试与脚本（`scripts/assemble.mjs`、`scripts/check-architecture.mjs`、`scripts/check-cloudflare.mjs`、`scripts/e2e-server.mjs`、`worker.ts`）已移除，替换为：
  - `tests/contact-api.test.mjs` + `tests/contact.test.mjs`：证明 5 分类私密表单、Turnstile、429 限流、固定收件人防中继、邮件头注入防护及 mock 发信行为；
  - `tests/cms-oauth.test.mjs`：证明 PKCE `S256`、HMAC state Cookie、仓库编辑者鉴权、严格 `postMessage` 握手及缺失配置 fail-closed 503；
  - `tests/navigation-migration.test.mjs` + `tests/navigation-data.test.mjs` + `tests/preferences.test.mjs`：证明线上覆盖保留、幂等迁移、隐私边界及 `poe2.page.navigation.v1` 存档与备份兼容；
  - `tests/edge-router.test.mjs` + `tests/wrangler.test.mjs` + `tests/smoke.test.mjs`：证明 `xinfei.li` 四按钮入口、Scheme A 404 隔离、退役留言板返回 404 与无 preview 配置。
