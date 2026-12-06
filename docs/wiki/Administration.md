# 站长管理

打开 [/admin/](https://poe2.page/admin/) 进入 Sveltia CMS。顶部保留 Cloudflare Web Analytics、Worker Observability 和返回首页入口。后台界面和配置公开可读；远程编辑使用 GitHub OAuth，回调仅向具备目标仓库写权限的账号返回令牌。

在「网址导航目录」中选择「PoE2.page 收录站点与分类」。展开网站卡片可编辑用途多选、评分、分类及显示状态。拖动卡片手柄调整数组顺序。修改旧卡片时保留原 ID，以兼容访客收藏。隐藏卡片仍可在此编辑。每日推荐标注和分类在同一文件，「站点全局配置」单独维护联系方式与监控链接。

正式后台保存会提交到 GitHub 的 `main` 分支，构建部署完成后才反映到站点。认证端点和回退流程见[部署说明](Deployment.md)。

本地调试时，在一次性 Git 副本中运行 `npm ci` 和 `npm run dev`，用 Chromium 浏览器打开本机的 `/admin/`，选择 **Work with Local Repository** 并授权访问副本根目录。保存后用 `git diff` 核对 JSON。参考 [Sveltia 本地编辑说明](https://sveltiacms.app/docs/workflows/local)。
