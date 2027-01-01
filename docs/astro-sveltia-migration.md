# Astro + Sveltia CMS 后端与数据契约说明

本文档记录 `poe2-page` 迁移至 Astro + Sveltia CMS 后的核心数据映射、API 契约、域名边界、版本兼容核实及待补齐配置。

## 1. 官方版本兼容核实

已通过 npm 官方元数据与 Astro / Cloudflare 官方文档核实，且与前端冻结交付一致（本地及 CI 均为 Node 24）：

- `astro`: `^7.4.13`（`engines.node >= 22.23.4`）
- `@astrojs/cloudflare`: `^14.4.9`（`peerDependencies: astro ^7.4.0, wrangler ^4.125.0`）
- `wrangler`: `^4.166.0`
- Sveltia CMS: `5.6.2`（`package.json`）
- 自定义 Worker 入口：Astro 6/7 已移除 `astro.config.*` 中的 `workerEntryPoint`，改为在 `wrangler.json` 指定 `"main": "./src/server/worker.ts"`，并在入口中调用 `@astrojs/cloudflare/handler` 的 `handle(request, env, ctx)`；`assets.run_worker_first: true` 确保域名边界与 归档路径隔离路由优先经 Worker 分发。
- 运行时绑定读取：通过 `src/server/edge-router.ts` 与 `src/server/cloudflare-env.ts` 的 `AsyncLocalStorage` 按请求注入 Cloudflare Worker `env`（规避 Astro v6/v7 `locals.runtime.env` getter 抛错）。

## 2. 域名与路由边界

- **主站仅绑定 `poe2.page`**：`wrangler.json` 仅声明 `poe2.page` 自定义域，`preview_urls: false`，无 preview 环境。
- **Host 白名单**：`src/server/edge-router.ts` 仅放行 `poe2.page` 及本地开发使用的 `localhost`、`127.0.0.1`、IPv6 回环地址；其余 Host 一律返回 `404`。国内提速实验已结束并拆除，不再提供额外测试域放行。未知路径由 Astro 返回 `404`，不为退役页面或资产保留专用路由。
- **归档子站路径隔离保留**：三个归档子站已与 `poe2.page` 解绑，不再有其他 Worker 接管主站的任何路径；`/market/*`、`/_market/*`、`/atlas/*` 与 `/poe2_*_(guide|codex).html` 在线上和本地均由 `poe2-page` 返回 `404`。

## 3. `src/data/sites.json` 数据映射与兼容性

`src/data/sites.json` 是顶层站点数组，按编辑顺序保存各站点及其推荐档位 `tier`。`src/data/navigation.json` 保存目录版本 `schemaVersion` 和分类 `categories`。读取层 `src/data/catalog.ts` 将两者合为 `{ "schemaVersion": 1, "categories": [...], "sites": [...] }`。

- **保留全部现有 `CatalogSite` 字段与稳定 ID**：
  - `id`（稳定 ID，与 `localStorage` 收藏完全兼容）
  - `title`、`url`、`description`、`language`（`zh-Hans`、`zh-Hant`、`en`、`zh-Hans-Hant`、`zh-Hant-en`、`zh-Hans-en`、`all`）、`category`（首页文字搜索使用的分类标签）、`mark`
  - 可选字段：`authorLabel`、`features`、`serverScope`（`'global' | 'china' | 'universal' | 'unknown'`）、`topics`（`SiteTopic[]`）、`checkedAt`（`YYYY-MM-DD`，最后核验日期，暂不显示）、`addedAt`（`YYYY-MM-DD`，加入日期；浏览器按本地日期显示含加入当天的 14 天 NEW 标记，缺省不显示）
  - 排布与可见性：`section`（`'websites' | 'tools'`）、`position`（非负整数排序键）、`hidden`（布尔值）
- **`categories` 映射（16 项，与 `public/admin/config.yml` 及 `src/scripts/types.ts` 完全对齐）**：
  - 每项结构：`{ "id": string, "name": string, "order": number }`
- **个人导航 `localStorage` 契约保持不变**：
  - 存储键：`poe2.page.navigation.v1`
  - 存档版本：`version: 1`，保留卡片尺寸、收藏 ID 与旧版个人网站的读取和持久化；隐藏公共站点的收藏 ID 仍保留在存档中，但不显示在目录。
  - 旧版 JSON 备份导入／导出界面及其未使用的辅助函数已退役。
  - 可选布尔字段 `showBanRisk` 与 `banRiskWarningDismissed` 分别保存风险目录开关、提示关闭状态，仅严格的 `true` 生效；旧存档缺省均为关闭。风险条目仅按 `primaryPurpose: "ban-risk"`（或兼容的首个主题）分类，不引入第二套公开数据源。
- **已落盘的线上 D1 覆盖迁移（非默认 seed）**：
  - 迁移时，原 `/api/navigation/catalog` 的返回结果与 D1 `navigation_site_overrides` 的只读核查一致：共 30 个公开有效站点（0 个隐藏公开站点），其中 29 项存在后台排序调整（`poe2db` 位于第 0 位），且 `usagi-deals`（`authorLabel: "作者 · 海绵宝宝爪巴儿"`）、`baicai-workshop`（`serverScope: "universal"`）、`filterblade`（`category: "工具"`）、`craft-of-exile`（`url: "https://www.craftofexile.com/?game=poe2"` + `features`）、`pob2`（`category: "工具"` + `features`）、`guigui-poe2-guide`（`serverScope: "universal"`）均完整保留。原接口现已退役，返回 `404`。
  - 3 个已拆出工具（`tool-trade`、`tool-atlas`、`tool-leveling`）及墓碑记录（`tool-regex`）均已排除；无任何私人反馈、留言、会话或库备份入仓；旧 D1 `poe2-market` 原样留存不删。

### 网站列表内排序

Sveltia CMS 5.6.2 的单文件集合仅在专用 Reorder 视图提供拖动，没有普通表格内手柄的配置项。`public/admin/inline-order.js` 在普通列表保留原生分组、筛选和标题节点，通过 `scripts/prepare-cms.mjs` 的版本哈希校验桥接分组预览与原生 `saveEntryUpdates`。每组只置换当前匹配条目的数组位置，移动条目同步 `position`；同一完整文件事务保存，继续校验原条目内容、Git revision 和本地写锁，不增加写入 API。标题链接与手柄分离；按字段查看时需切回目录顺序才可手动移动。

## 4. API 路由契约

### Sveltia CMS GitHub OAuth

- `GET /api/cms/auth`：与 `public/admin/config.yml` 完全对齐（`base_url: https://poe2.page`、`auth_endpoint: /api/cms/auth`），固定回调 `https://poe2.page/api/cms/callback`，拒绝开放重定向参数与跨域 Referer；签发随机 `state` + PKCE `S256` 并写入 HMAC 签名 `HttpOnly; Secure; SameSite=Lax; Path=/api/cms/callback` Cookie。
- `GET /api/cms/callback`：单次校验 `state` 与签名 Cookie 并立即清除；附带 `code_verifier` 换取 GitHub token；调用 GitHub Repos API 校验 `permissions.push || permissions.maintain || permissions.admin`（非仓库编辑者返回 403 且绝不回传 token）；成功时以带随机 `nonce` 的严格 CSP 与固定 `targetOrigin` 完成 `postMessage` 握手。

### 私密联系作者表单（2026-12-02 已退役）

原 `POST /api/contact`（Turnstile + 限流 + Cloudflare Email）已由静态联系弹窗取代（PR #26），对应路由、Secret 与测试均已删除；`/api/contact` 现返回 `404`，由 `scripts/smoke.mjs` 与 `tests/smoke.test.mjs` 守卫不得重新出现。

## 5. 测试替换说明

- 公开留言板、旧 D1 后台与退役页面均已移除，对应测试由以下新测试替代并证明新职责：
  - `tests/cms-oauth.test.mjs`：PKCE `S256`、HMAC state Cookie、仓库编辑者鉴权、严格 `postMessage` 握手及缺失配置 fail-closed 503；
  - `tests/navigation-migration.test.mjs` + `tests/navigation-data.test.mjs` + `tests/preferences.test.mjs`：线上覆盖保留、幂等迁移、隐私边界及 `poe2.page.navigation.v1` 存档兼容；
  - `tests/edge-router.test.mjs` + `tests/wrangler.test.mjs` + `tests/smoke.test.mjs`：Host 白名单边界（禁止绑定无关域名、未配置 Host 返回 404）、归档子站路径 404 隔离与无 preview 配置；`e2e/home-and-cms.spec.ts` 验证本地 Worker 对未知路径和退役页面、资产及 API 返回 404。
