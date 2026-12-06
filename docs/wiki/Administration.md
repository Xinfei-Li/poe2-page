# 站长管理

打开 [/admin/](https://poe2.page/admin/) 进入 Sveltia CMS。顶部保留 Cloudflare Web Analytics、Worker Observability 和返回首页入口。后台界面和配置公开可读；远程编辑使用 GitHub OAuth，回调仅向具备目标仓库写权限的账号返回令牌。

进入「网站条目」后，默认筛选为「只看隐藏」。打开筛选菜单可切换至「只看公开」或取消筛选查看全部。桌面表格按行列出站点，点击名称可编辑，右侧同步预览首页卡片。重排前清除筛选并进入手动排序。站点保存在 `src/data/sites.json`，收录及交接时保留既有 ID、字段及数组顺序。「设置 → 导航分类与推荐标注」维护分类及每日推荐标注，「设置 → 站点全局配置」维护联系方式与监控链接。

正式后台保存会提交到 GitHub 的 `main` 分支，构建部署完成后才反映到站点。认证端点和回退流程见[部署说明](Deployment.md)。

首次使用条目集合时，请重新打开后台。收录交接应提供稳定 ID、网址和隐藏状态。重排会改变编辑器地址中的数组位置，后续复核请在集合内搜索站名。多人同时修改同一条记录时，刷新并重新打开后核对对方的更改再保存。

本地调试时，在一次性 Git 副本中运行 `npm ci` 和 `npm run dev`，用 Chromium 浏览器打开本机的 `/admin/`，选择 **Work with Local Repository** 并授权访问副本根目录。保存后用 `git diff` 核对 JSON。参考 [Sveltia 本地编辑说明](https://sveltiacms.app/docs/workflows/local)。
