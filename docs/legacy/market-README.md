> 历史原始说明，仅供溯源。部署方式已失效；请使用仓库根目录 README。

# PoE2 市集档案 · poe2.page/market

独立 Cloudflare Worker；市集路由为 poe2.page/market 和 poe2.page/market/_，异界天赋路由为 poe2.page/atlas 和 poe2.page/atlas/_。旧域名 xinfei.li 由主站 Worker 永久跳转到相同路径。
保留 fragrant-sky-74c7 的自定义域名和原静态文件。不要把本压缩包上传覆盖原 Worker。

## 部署（Windows PowerShell / macOS Terminal）

安装 Node.js 22.13 或更高版本，解压，进入本目录，运行：

```sh
npm install
npm run setup
```

前端已经编译在 dist 中，无需先构建。脚本会打开 Cloudflare 登录，创建 D1，提示粘贴 database_id，初始化表，提示输入站长密码，最后部署新 Worker `poe2-market`。密码使用你自己选择的值；不会写入下载包或前端。首次 `secret put` 若询问创建 Worker，选择创建 `poe2-market`。

若账户已有同名 Worker 或 D1，请先检查归属，避免覆盖：可在 wrangler.json 和 setup.mjs 中同时修改名字，或者把已有且确认为本项目的 D1 ID 填入 wrangler.json，跳过创建。如果创建数据库后中断，可从 Cloudflare D1 页面复制 ID 填入配置再重跑。

只有登录你有 poe2.page 管理权限的 Cloudflare 账户后，脚本才能部署。Worker 路由使用域名现有的 Cloudflare 代理 DNS；不要新建数据库或改动现有 D1 绑定。

## 使用和权限

- 异界天赋编辑页可点击“导出手机长图”：含关键标记的赛季天赋依次放在上方，完整主树放在下方，保留分支数字与关键天赋信息，无网址水印。支持预览、PNG 下载及支持文件分享的浏览器；图片在浏览器内生成，使用当前未保存的选择。
- 分类：碑牌、武器、护甲、首饰、珠宝、其他。
- 公共档案所有访客可读；站长登录后可增加和修改。
- 访客编辑只保存当前浏览器，可导入/导出 JSON。
- 登录 /market/login；会话有效8小时，使用 HttpOnly/Secure Cookie。
- 同一IP每15分钟最多5次登录尝试；密码只存 Cloudflare Secret。
- 公共写入在服务器验证登录和同源；前端隐藏按钮不是权限判断依据。
- 更换密码：`npx wrangler secret put ADMIN_PASSWORD`。立即撤销所有旧会话：`npx wrangler d1 execute poe2-market --remote --command "DELETE FROM sessions"`。
- 本版用密码登录，不依赖 ChatGPT 登录或 Cloudflare Access 配置。

## 迁移旧档案

本包包含原界面、字体、背景和示例筛选条件，但不含旧网站数据库中的个人档案。
公共档案保存在原 D1，无需迁移。管理员 Cookie 不跨域，迁移后需要在 poe2.page 重新登录一次。

## 首页入口

在原静态网页的导航栏加入：

```html
<a href="/market/">PoE2 市集档案</a>
```

此包没有修改原首页；需要原首页 HTML 才能精确插入入口。

## 更新与回退

修改源码后运行 `npm run build`，然后 `npm run deploy`。不需要重复初始化。
若只想解除市集，删除新 Worker 的两条 Routes 即可，保留旧 Worker 和域名。
保留 D1 数据库以免丢失公共档案；本地档案请定期导出。

官方路由说明：https://developers.cloudflare.com/workers/configuration/routing/routes/

## 验证记录

已通过前端生产构建、Wrangler 部署干跑，以及路由隔离、匿名只读、登录、拒绝跨站写入、档案校验、退出和登录限速测试。当前环境启动本地 Workers 模拟器时发生网络接口系统错误，因此未完成模拟器端到端浏览器验证，也尚未验证真实账户部署。
