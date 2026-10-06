# Poe2.page · 流放之路 2 导航

网站导航、剧情攻略、市集档案和异界天赋共用一个 Cloudflare Worker。项目使用 npm workspaces 管理两个前端应用，根目录统一构建、检查和部署。

源码仓库：[Xinfei-Li/poe2-page](https://github.com/Xinfei-Li/poe2-page)（私有）。本机工作目录：`E:\90_Projects\PoE2_Page`。

## 功能与网址

| 网址                                               | 功能                                   |
| -------------------------------------------------- | -------------------------------------- |
| `/`                                                | 分类导航、个人收藏与留言板             |
| `/poe2_leveling_guide.html`                        | 剧情攻略目录                           |
| `/poe2_act1_guide.html` 至 `/poe2_act4_guide.html` | 第一至第四章攻略                       |
| `/poe2_interludes_guide.html`                      | 幕间攻略                               |
| `/poe2_endgame_guide.html`                         | 终局指南                               |
| `/poe2_crafting_codex.html`                        | 制作指南                               |
| `/market/`、`/market/editor`                       | 市集档案目录与编辑器                   |
| `/atlas/`、`/atlas/editor/`                        | 异界天赋目录与编辑器、手机长图导出     |
| `/market/login`                                    | 站长登录                               |
| `/admin`                                           | 公共目录、用户推荐、访问统计与留言管理 |

旧后台地址 `/market/navigation-admin` 会以 303 跳转到 `/admin`。后台不出现在公开页面导航中，站长需手动输入地址。

正式域名为 `https://poe2.page`。旧域名 `https://xinfei.li` 永久跳转到新域名，并保留路径和查询参数。

## 环境与本地运行

推荐 Node.js 24 LTS 和 npm，最低 Node.js 22.13。所有命令均在仓库根目录执行。

```sh
npm ci
npx wrangler d1 execute poe2-market --local --file apps/market/schema.sql
npm run dev
```

`npm run dev` 先构建完整站点，再启动本地 Worker；地址以 Wrangler 输出为准，通常是 `http://localhost:8787`。它使用本地 D1，不修改线上数据库。修改源文件后重新运行构建，Wrangler 会读取新的产物。

需要在本地验证站长登录时，在根目录自行创建 `.dev.vars`，设置 `ADMIN_PASSWORD`。该文件已被 Git 忽略，禁止提交真实密码。

## 目录与职责

```text
apps/
  home/
    data/                服务端默认公共目录，不覆盖 D1 中的后台修改
    shared/              目录分类、投稿、统计与留言的共用类型和校验
    server/              公共目录、站长管理、投稿、聚合统计与留言 API
    src/
      pages/             首页与站长管理页面组合
      components/        网站卡片、分类筛选、管理表单、留言、统计与 SVG 插图
      data/              默认公共目录的兼容导出
      hooks/             动态目录、筛选、个人偏好、后台编辑、留言与统计状态
      lib/               存档解析、API 请求、事件上报与目录备份
      styles/            首页、分类、后台、留言与统计的独立样式
    guides/
      pages/             各章 HTML 内容
      data/              章节清单与进度存储配置
      styles/            攻略共享样式和页面专属样式
      scripts/           进度、主题、导航等浏览器逻辑
      assets/            攻略图片
      reference/         原始攻略参考资料
    public/              首页静态资源
  market/
    src/
      pages/             市集目录、天赋目录、市集编辑页面
      components/        通用 UI 与市集编辑组件
      hooks/             状态、加载、保存、分组与交互操作
      data/              词条字典、筛选配置、天赋索引和初始档案
      lib/               数据校验、存档、导入导出及纯逻辑
      styles/            公共样式与目录样式
    server/
      routes/            登录、市集 API 与资源路由
      views/             服务端登录页面
      auth.ts            会话 Cookie 与身份校验
    public/atlas/        独立天赋编辑器的页面、模型、样式和图片导出
    schema.sql           D1 基础表结构
scripts/                 构建、验收与部署后检查
migrations/              已有 D1 环境的增量迁移
tests/                   合并路由及攻略兼容性测试
e2e/                     桌面与手机浏览器验收
docs/                    架构与部署说明
worker.ts                唯一站点入口与应用分流
wrangler.json            唯一生产部署配置
```

详见 [架构说明](docs/architecture.md)、[剧情攻略后续改造说明](docs/guide-architecture.md) 和 [预览与发布流程](docs/preview-workflow.md)。

## 常用命令

| 命令                   | 用途                             |
| ---------------------- | -------------------------------- |
| `npm run format`       | 格式化源代码和文档               |
| `npm run format:check` | 检查格式，不修改文件             |
| `npm run typecheck`    | 严格 TypeScript 检查             |
| `npm test`             | 原有功能测试和合并回归测试       |
| `npm run build`        | 构建全部页面到根目录 `dist`      |
| `npm run check`        | 格式、类型、测试和构建的完整检查 |
| `npm run deploy:check` | Wrangler 部署干跑，不上传        |
| `npm run deploy`       | 完整检查通过后发布               |

生成的 `dist`、`archive-store.js` 和 `guide-config.js` 不作为编辑入口。提交源代码及根目录 `package-lock.json`，不要提交 `node_modules`、本地数据库、日志、密码或备份。

自动浏览器验收：首次执行 `npx playwright install --with-deps --only-shell chromium` 安装浏览器，再运行 `npm run check:all`。测试使用独立本地数据库，详情见 [浏览器验收说明](docs/browser-acceptance.md)。

## 数据与权限

- 公共市集和天赋档案继续使用现有 D1 数据库 `poe2-market`，绑定名为 `DB`。
- 公共导航目录由默认数据与 D1 的覆盖记录合并，后台的新增、修改、排序、显隐和删除在重新部署后保留；访客通过公开 API 动态加载目录。
- 普通访客可读取公共档案；公共写入由服务端验证登录和请求来源。
- 管理密码使用 Worker Secret `ADMIN_PASSWORD`，不进入前端包或 GitHub。
- 登录 Cookie 为 HttpOnly、Secure、SameSite=Strict，作用于 `/`，供 `/admin` 和市集 API 共用；会话有效期 8 小时。登录会清理旧 `/market` 路径 Cookie，退出会清理两种路径。
- 登录限速与会话记录存储在 D1。
- 本地档案、剧情进度、导航最爱与个人网站保存在当前浏览器的 localStorage。GitHub、D1 和后台目录备份都不会自动备份这些浏览器数据。
- 访问统计只汇总首页访问及公共卡片点击，按 UTC 日期统计；不上传个人收藏列表、个人站点击或原始 IP。
- 留言先进入待审核队列，站长明确公开后才显示留言和回复；未公开留言与管理接口不对访客开放。
- 同域名下重构不会清除本地存储；不同域名之间的浏览器存档不会自动互通。

## GitHub 与 Cloudflare 自动部署

Worker `poe2-page` 已连接本仓库的 `main` 分支。推送到 `main` 会触发 Cloudflare Builds；配置位于该 Worker → Settings → Builds：

| 配置              | 值                         |
| ----------------- | -------------------------- |
| Production branch | `main`                     |
| Root directory    | `/`                        |
| Build command     | `npm run check:cloudflare` |
| Deploy command    | `npx wrangler deploy`      |
| Node.js           | `24`                       |

构建环境变量 `NODE_VERSION=24`，正式 Worker 部署 `main`，预览 Worker 部署 `preview`。平台安装依赖后执行代码检查和自动浏览器验收；任何一步失败都会阻止发布。根目录 `.github/workflows/ci.yml` 另外执行 GitHub 侧检查与浏览器验收，本身不持有 Cloudflare 部署密钥。

首次部署前登录 Cloudflare：`npx wrangler login`。新 Worker 需要独立设置 `ADMIN_PASSWORD`：

```sh
npx wrangler secret put ADMIN_PASSWORD
```

Cloudflare 不允许读取旧 Worker Secret 的明文，因此迁移新 Worker 时需要重新录入原密码；无需更换公共数据库。线上已有数据库时不要运行旧初始化脚本。`docs/legacy` 仅用于查阅来源，不能作为现行部署说明。

## 更新、备份与回退

日常修改先进入 `preview` 分支，在独立预览环境确认后再合并到 `main` 发布正式站。预览站使用独立 D1，详见 [预览与发布流程](docs/preview-workflow.md)。写入行为在一次性本地 Worker/D1 中验收，线上只进行页面、目录和鉴权边界的只读检查。

已有数据库按编号执行尚未安装的迁移。已有导航管理和统计的环境，本次需增加 `0004-guestbook.sql`（留言及限流）和 `0005-navigation-directory-refresh.sql`（移除重复正则卡片、补缺失的折扣站个人站标注）；`0005` 不覆盖已有非空作者标注。先备份并迁移预览环境，完成构建与只读验收，再备份、迁移正式环境，最后合并 `main`。Cloudflare 自动构建不会替你执行数据库迁移，完整命令见 [首页导航迁移说明](docs/navigation-home.md#数据库迁移与发布)。

D1 备份示例（备份目录不提交 Git）：

```sh
npx wrangler d1 export poe2-market --remote --output .local/poe2-market-backup.sql
```

站长后台的「导出目录备份」可下载当前完整公共目录 JSON，包括隐藏卡片及其配置，不受搜索或分组筛选影响。该文件不含密钥、投稿、私人收藏、统计或删除记录，不能替代全库 SQL 备份；当前不提供目录导入功能。

普通版本回退可在 Cloudflare Deployments 选择已验证版本，或 Git revert 后重新自动部署。代码回退不会撤销数据库数据修改；目录覆盖记录、删除标记、统计、留言及回复都应保留，`0005` 已写入的去重标记也不会自动撤销。删除旧 Worker 不得删除原 D1 数据库。

## 来源与许可

剧情攻略基于 [domistae/poe2-leveling](https://github.com/domistae/poe2-leveling)，保留 `Copyright (c) 2026 domistae` 和 [MIT License](LICENSE)。第三方样式许可保留在 `apps/market/vendor`。图片、字体、游戏术语和第三方素材的权利归各自权利人，不能从代码许可推断其授权。

本项目为非官方玩家工具站，与 Grinding Gear Games 无隶属或背书关系。

## 首页导航与站长管理

首页按最爱、常用网站、工具目录分层，保留游戏背景、包住三个区块的整块毛玻璃底板与卡片。顶栏图标按钮直接切换大、中、小三档：小卡保留名称、图标和语言，中卡增加简介、网址及已核实个人站的作者，大卡再增加功能要点、分类与内置工具插画。右上角语言标使用 13px 正常字重文字。尺寸与个人收藏保存在当前浏览器。

区服与用途分别筛选，并可结合文字搜索。区服分国际服、国服、通用、待核实；国服或国际服筛选同时包含通用资源，语言不用于推断区服。一个网站可有多种用途，如剧情攻略、BD 配装、资料、交易物价、过滤器或藏身处。旧存档没有分类时按待核实处理，不会清除收藏。

默认目录共 26 条：23 个常用网站、3 个本站工具。本次新增 HideoutShowcase、国服通货监控、PoE2 Wiki、Exiled Exchange 2、在线角色天赋、POE2 Skills、一乐过滤和国服官网；重复的正则工具合并到流放工坊入口。后台维护后的实际数量可以不同。站点依据和版本限制见 [网站核对记录](docs/navigation-research-20261006.md)。

用户新增的网站信息另交站长查看，不自动公开；提交失败时可在首页的「待提交网站」区域重试。个人站作者仅标注在对应卡片内，首页页脚不显示攻略署名或后台链接。攻略来源与许可仍保留在本文件、攻略页面和许可证中。

普通访客的首页、市集与天赋页面不显示站长登录或管理入口。站长手动打开 `/admin`，未登录时以 303 跳转到 `/market/login?next=/admin`。使用原有站长密码登录后，可在「网站卡片」中新增、编辑、排序、显示/隐藏、删除和导出公共目录；在「用户推荐」中先把推荐带入编辑器，确认保存后才发布；在「访问统计」中查看今日、近 7 天和近 30 天的 UTC 聚合趋势及点击排行；在「留言管理」中审核、回复、隐藏或删除留言。

首页留言板只展示审核公开的留言和站长回复。提交失败保留输入；保存回复不会自动公开待审核留言。页脚提供[站长的 B 站](https://space.bilibili.com/143541859)链接，不嵌入视频或自动加载该站内容。

统计包含刷新次数，不是独立访客数，也不追溯部署前的历史访问。页面和管理 API 均由服务端校验会话。动态目录、默认数据与 D1 覆盖规则、个人存储边界和数据库迁移见 [首页导航说明](docs/navigation-home.md)。
