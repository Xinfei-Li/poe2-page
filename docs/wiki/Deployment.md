# 正式发布

## 环境与技术栈

| 环境 | 分支   | Worker      | 运行时 / 适配器                                           | 网址                           |
| ---- | ------ | ----------- | --------------------------------------------------------- | ------------------------------ |
| 正式 | `main` | `poe2-page` | Astro `^7.4.13` + `@astrojs/cloudflare ^14.4.9` + Node 24 | [poe2.page](https://poe2.page) |

- 项目采用**单正式环境**发布（`preview_urls: false`，不建云端 `preview` 环境），日常开发通过本地 `astro check`、单测、`astro build`、`wrangler deploy --dry-run` 与本地 Worker 烟雾验证，正式上线后配合 Cloudflare Workers 版本回退（`wrangler rollback`）保障恢复能力。
- 主站 `poe2-page` **仅绑定 `poe2.page`**，禁止重新绑定 `xinfei.li`。`xinfei.li` 四按钮入口已独立拆分为单独项目（`Xinfei-Li/xinfei-portal`、独立 Worker `xinfei-portal`），本站 `src/server/edge-router.ts` 对 `xinfei.li`、未知 Host、`/xinfei/*` 与 `/portal-assets/*` 统一返回 404，不会误渲染入口页。
- 方案 A 拆仓后的三个工具独立仓库（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`）各自以独立 Worker Routes 挂载至 `poe2.page` 对应路径；`src/server/edge-router.ts` 对 `/market/*`、`/_market/*`、`/atlas/*` 与 `/poe2_*_(guide|codex).html` 返回 404，避免本地或回落路由冲突。
- 旧 D1 数据库 `poe2-market`（`78a33a77-81a0-4e68-a861-ff3552dbacf3`）**原样保留在 Cloudflare 账号中，不删除任何表或数据**；主站切换至 Git/Sveltia CMS 真相源（`src/data/sites.json`）后，`poe2-page` Worker 不再绑定该 D1。

## 数据迁移与校验（幂等）

迁移脚本以线上实际有效目录或获准只读 D1 `navigation_site_overrides` 导出为依据，严禁仅搬默认 seed 丢失后台覆盖，并拒绝任何包含隐私/反馈/会话字段的输入：

```sh
# 预览迁移结果（不落盘）
node --experimental-strip-types scripts/migrate-navigation.mjs --dry-run

# 从完整快照导入站点数组。日常编辑使用 CMS；导入不会写入全局分类和推荐标注。
node --experimental-strip-types scripts/migrate-navigation.mjs

# 校验 src/data/sites.json 结构、顺序、唯一性与隐私边界
node --experimental-strip-types scripts/validate-navigation.mjs
```

## 必需的线上配置（本机执行，请勿在聊天中发送任何密钥）

配置缺失时 `/api/cms/*` 与 `/api/contact` 均按 fail-closed 返回 `503`，前台联系表单提交按钮保持禁用，绝不伪造成功：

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
2. **私密联系表单人机验证（Cloudflare Turnstile）**
   - 在 Cloudflare Turnstile 为域名 `poe2.page` 创建站点密钥对：
     - 前台公开 Site Key：在构建环境设置 `PUBLIC_TURNSTILE_SITE_KEY`（或写入 `src/data/site-config.json` 的 `turnstileSiteKey`）。
     - 后端 Secret Key 在本机终端设置：
       ```sh
       npx wrangler secret put TURNSTILE_SECRET_KEY
       ```
3. **私密联系表单发信（优先 Cloudflare Email 已验证收件地址）**
   - 在 Cloudflare Email Service / Email Routing 为发信域名完成 SPF/DKIM/DMARC 校验，并验证收件人邮箱。
   - 在根目录 `wrangler.json` 的 `send_email[0]` 补齐 `"destination_address": "<已验证收件邮箱>"`，在平台层锁定固定收件人防中继。
   - 在本机终端设置固定收件人与发件人 Secret（公开展示邮箱按需配置 `PUBLIC_CONTACT_EMAIL` 或 `src/data/site-config.json`）：
     ```sh
     npx wrangler secret put CONTACT_TO_EMAIL
     npx wrangler secret put CONTACT_FROM_EMAIL
     ```
4. **轻量监控（不新建仪表盘或监控 D1）**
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

线上只读检查仅发送 `GET`，不执行页面脚本、不登录、不发送真实邮件。

## 回退

网站集合拆分后，站点只写入 `src/data/sites.json`，分类、版本和推荐标注写入 `src/data/navigation.json`。合并迁移前，用最新主分支目录逐字段核对两个文件的组合结果。回退时如果站长已有新编辑，先从最新提交组合这两个文件，再随旧版读取层和 CMS 配置一起回退，以保留迁移后的收录及排序。

在 Cloudflare Deployments 回退到已验证版本，或执行 `npx wrangler rollback` / `git revert`。`poe2-market` D1 数据库保持原样不受回退影响。
