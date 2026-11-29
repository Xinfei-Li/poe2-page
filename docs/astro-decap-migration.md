# Astro + Decap CMS 后端与数据契约说明

本文档记录 `poe2-page` 迁移至 Astro + Decap CMS 后的核心数据映射、API 契约、版本兼容核实及待补齐配置，供 UI/脚手架与后端整合对齐。

## 1. 官方版本兼容核实

已通过 npm 官方元数据与 Astro / Cloudflare 官方文档核实当前稳定组合（本地及 CI 均为 Node 24）：

- `astro`: `^7.4.13`（`engines.node >= 22.23.4`）
- `@astrojs/cloudflare`: `^14.4.9`（`peerDependencies: astro ^7.4.0, wrangler ^4.125.0`）
- `wrangler`: `4.166.0`（仓库现有版本直接满足 `^4.125.0`）
- 自定义 Worker 入口：Astro 6/7 已移除 `astro.config.*` 中的 `workerEntryPoint`，改为在 `wrangler.json` 指定 `"main": "./src/server/worker.ts"`，并在入口中调用 `@astrojs/cloudflare/handler` 的 `handle(request, env, ctx)`；`assets.run_worker_first: true` 确保 `xinfei.li` 与 Scheme A 路由优先经 Worker 分发。
- 运行时绑定读取：`src/server/cloudflare-env.ts` 同时兼容 Astro 6/7 原生 `cloudflare:workers` `env` 与 Astro 5 `locals.runtime.env`。

## 2. `src/data/navigation.json` 数据映射与兼容性

目标文件格式：`{ "schemaVersion": 1, "categories": [...], "sites": [...] }`

- **保留全部现有 `CatalogSite` 字段与稳定 ID**：
  - `id`（稳定 ID，与 `localStorage` 收藏完全兼容）
  - `title`、`url`、`description`、`language`（`'zh-Hant' | 'zh-Hans' | 'en' | 'all'`）、`category`（卡片角标文案）、`mark`
  - 可选字段：`authorLabel`、`features`、`artwork`（`'trade' | 'atlas' | 'leveling' | 'regex'`）、`serverScope`（`'global' | 'china' | 'universal' | 'unknown'`）、`topics`（`SiteTopic[]`）
  - 排布与可见性：`section`（`'websites' | 'tools'`）、`position`（非负整数排序键）、`hidden`（布尔值）
- **`categories` 映射（11 项现有 `siteTopics` / `topicLabels`）**：
  - 每项结构：`{ "id": SiteTopic, "label": string, "order": number }`
  - 顺序：`campaign`（剧情攻略）→ `builds`（BD 配装）→ `database`（资料查询）→ `documents`（攻略文档）→ `economy`（交易物价）→ `filters`（物品过滤）→ `hideout`（藏身处）→ `community`（论坛社区）→ `official`（官方资讯）→ `tools`（实用工具）→ `cosmetics`（外观折扣）。
- **个人导航 `localStorage` 与备份契约保持不变**：
  - 存储键：`poe2.page.navigation.v1`
  - 个人备份格式：`format: 'poe2.page.navigation'`, `version: 1`
- **已核实的线上 D1 覆盖差异（严禁仅搬默认 seed）**：
  - 线上 `https://poe2.page/api/navigation/catalog` 与只读核查 D1 `navigation_site_overrides` 一致：共 30 个公开有效站点，其中 29 项存在后台排序调整（`poe2db` 位于第 0 位），且 `usagi-deals`（`authorLabel`）、`baicai-workshop`（`serverScope`）、`filterblade`（`category`）、`craft-of-exile`（`url` + `features`）、`pob2`（`category` + `features`）、`guigui-poe2-guide`（`serverScope`）均有线上后台覆盖。
  - 3 个已拆出工具（`tool-trade`、`tool-atlas`、`tool-leveling`）及墓碑记录（`tool-regex`）均已被迁移逻辑过滤排除，不重回首页目录。
- **单写约定**：本分支先交付幂等迁移脚本 `scripts/migrate-navigation.mjs` 与校验脚本 `scripts/validate-navigation.mjs`，待拿到 UI 冻结 SHA 合并整合后由单一方执行落盘生成最终 `src/data/navigation.json`。

## 3. API 路由契约

### Decap CMS GitHub OAuth

- `GET /api/cms/auth`
  - 供 Decap CMS `public/admin/config.yml` 配置：`backend.base_url: https://poe2.page`、`backend.auth_endpoint: /api/cms/auth`（`name: github`、`repo: Xinfei-Li/poe2-page`、`branch: main`）。
  - 固定回调 `https://poe2.page/api/cms/callback`，拒绝开放重定向参数与跨域 Referer；签发随机 `state` + PKCE `S256` 并写入 HMAC 签名 `HttpOnly; Secure; SameSite=Lax; Path=/api/cms/callback` Cookie。
- `GET /api/cms/callback`
  - 单次校验 `state` 与签名 Cookie 并立即清除；附带 `code_verifier` 换取 GitHub token；调用 GitHub Repos API 校验 `permissions.push || permissions.maintain || permissions.admin`（非仓库编辑者直接返回 403 且绝不回传 token）。
  - 成功时使用带随机 `nonce` 的严格 CSP 与固定 `targetOrigin`（无 `*` 通配符）完成 `authorizing:github` → `authorization:github:success:...` 握手。

### 私密联系作者表单

- `POST /api/contact`（`Content-Type: application/json`，最大 16 KB，校验同源 `Origin` / `Sec-Fetch-Site`）
- 请求体：`{ category, message, websiteUrl?, websiteName?, replyEmail?, turnstileToken, honeypot? }`
  - `category`: `'bug' | 'share-site' | 'broken-link' | 'suggestion' | 'other'`
  - `message`: 10..4000 字
  - `share-site` 必须同时提供 `websiteName`（1..80 字）与公开 `http(s)` `websiteUrl`
  - `replyEmail` 可选（严格单地址防邮件头注入）
- 响应：
  - 仅在邮件发送接口确认成功后返回 `200 { "ok": true }`
  - 失败返回 `{ "ok": false, "code": "...", "message": "..." }`
  - 限流返回 `429`（`Retry-After: 60`）
  - 缺少配置返回 `503`（`CONTACT_NOT_CONFIGURED`）
- 不记录正文、邮箱或 token 日志。

## 4. 旧留言板测试替换说明

- 公开留言板已按需求移除，原有 `scripts/smoke.mjs` 与 `tests/smoke.test.mjs` 中的公开留言板与旧 `/login` 断言已更新为验证新契约：确认 `/api/guestbook` 与 `/api/guestbook/admin` 返回 `404`、`/api/contact` 拒绝 `GET`（`405`）、`/admin/config.yml` 不含 `client_secret`、`/api/cms/auth` 返回 `302` 或 fail-closed `503`。
- 新增 `tests/contact-api.test.mjs`、`tests/cms-oauth.test.mjs`、`tests/navigation-migration.test.mjs`、`tests/edge-router.test.mjs` 完整覆盖新行为与迁移保留；待与 UI 分支整合移除旧 `apps/home/` 后，再一并清理仅依赖旧 React/D1 `apps/home/` 的历史测试文件。
