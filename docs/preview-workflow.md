# 预览与正式发布

| 环境 | 分支      | Worker              | 数据库              | 网址                      |
| ---- | --------- | ------------------- | ------------------- | ------------------------- |
| 正式 | `main`    | `poe2-page`         | `poe2-market`       | https://poe2.page         |
| 预览 | `preview` | `poe2-page-preview` | `poe2-page-preview` | https://preview.poe2.page |

根目录 `wrangler.json` 的默认配置发布正式站，`env.preview` 发布预览站。预览环境仅绑定 preview.poe2.page 子域名，单独绑定测试 D1，并返回禁止搜索收录的响应头和 robots.txt。预览页面可公开访问，不应放入私人数据；禁止搜索收录不等同访问控制。

## 日常修改

1. 从最新 `preview` 创建功能分支，修改源代码。
2. 运行 `npm run check:all` 和两个环境的部署干跑；攻略改动必须通过旧进度兼容测试。
3. 涉及 D1 表或数据迁移时，先备份预览数据库并按编号执行尚未安装的迁移，再将功能分支合并到 `preview` 并推送。本次已有导航环境需要 `0004-guestbook.sql` 和 `0005-navigation-directory-refresh.sql`；后者依赖 `0002` 的目录覆盖表，负责去重及补缺失的个人站标注，见 [导航迁移说明](navigation-home.md#数据库迁移与发布)。
4. 本地完成手机布局、保存和导入导出的写入验收，确认预览构建成功并通过线上只读检查；需要数据库迁移时，先备份和迁移正式 D1，再将 `preview` 合并到 `main`。该合并会触发正式发布。
5. 发布后只读检查正式网址和 API。需要回退时，对合并提交使用 Git revert 并重新发布；代码回退不会回退数据库内容、后台目录覆盖记录、去重删除标记、留言、回复或统计。

不直接在预览站编辑线上档案。两个域名的浏览器本地存档、登录会话和 D1 数据互相独立。需要测试素材时，在本地使用示例档案或手工导入，测试数据不会自动进入正式数据库。

自动浏览器验收只使用一次性本地 Worker/D1，禁止改为预览或正式地址。线上验收不创建卡片、不改排序、不删除数据、不提交模拟推荐、留言、站长回复或统计事件。Cloudflare Builds 不执行数据库迁移，部署新代码之前须完成对应环境的备份和增量迁移。

本次顺序为：预览 D1 备份 → 预览缺失迁移 → 推送 `preview` → 等待检查与预览部署 → 预览只读验收 → 正式 D1 备份 → 正式缺失迁移 → 合并并推送 `main` → 正式只读验收。以当前提交的检查结果为准，不把旧提交通过或检查正在运行当作本次通过。

## 线上只读检查

```sh
npm run smoke -- https://preview.poe2.page
npm run smoke -- https://poe2.page
```

脚本仅发 GET，检查页面与静态资源、公共档案、公共导航目录和已公开留言，并验证以下边界：

- `/market/navigation-admin`、其尾斜杠地址和 `/admin/` 以 303 跳转到 `/admin`。
- 匿名 `/admin` 以 303 跳转到 `/market/login?next=/admin`，响应不缓存。
- 公共 `GET /market/api/guestbook` 返回留言列表与分页标记，只允许 `published` 记录。
- 留言管理 `GET /market/api/guestbook/admin` 和目录、推荐、统计管理接口拒绝匿名访问，返回 403。

脚本不执行首页 JavaScript，不发送访问统计，不登录或写入留言。分类交互、B 站链接、留言审核与回复、登录后刷新等操作在本地浏览器环境检查。普通页面不显示后台入口，站长正常维护时手动输入 `/admin`。

## 初始化和手动操作

```sh
# 本地预览，使用本机模拟数据库
npx wrangler d1 execute DB --env preview --local --file apps/market/schema.sql
npm run dev:preview

# 仅在新建或恢复预览数据库时初始化，不能改为正式环境
npx wrangler d1 execute DB --env preview --remote --file apps/market/schema.sql

# 仅检查配置，不上传
npm run deploy:check
npm run deploy:preview:check

# 手动发布预览
npm run deploy:preview
```

预览站使用独立的 `ADMIN_PASSWORD` Secret，通过 `npx wrangler secret put ADMIN_PASSWORD --env preview` 设置；不要复用正式密码。本机初始化生成的密码保存在未跟踪的 `.local/preview-admin.secret`，不要提交或复制到文档。

## Cloudflare Builds

预览 Worker 连接同一 GitHub 仓库，但生产分支选择 `preview`，构建命令为 `npm run check:cloudflare`，部署命令为 `npx wrangler deploy --env preview`，Node.js 版本为 24。正式 Worker 继续连接 `main`。两个 Worker 均不启用其他分支的自动预览。

浏览器验收通过后才会自动部署，见 [自动浏览器验收](browser-acceptance.md)。GitHub 检查会覆盖 `main`、`preview` 和 Pull Request。当前未配置强制分支保护，合并前需确认检查通过；不能把 CI 正在运行当作已经通过。
