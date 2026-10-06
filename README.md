# Poe2.page · 流放之路 2 导航

网站导航、剧情攻略、市集档案和异界天赋共用一个 Cloudflare Worker。项目使用 npm workspaces 管理两个前端应用，根目录统一构建、检查和部署。

源码仓库：[Xinfei-Li/poe2-page](https://github.com/Xinfei-Li/poe2-page)（私有）。本机工作目录：`E:\90_Projects\PoE2_Page`。

## 功能与网址

| 网址                                               | 功能                               |
| -------------------------------------------------- | ---------------------------------- |
| `/`                                                | 个人网站导航                       |
| `/poe2_leveling_guide.html`                        | 剧情攻略目录                       |
| `/poe2_act1_guide.html` 至 `/poe2_act4_guide.html` | 第一至第四章攻略                   |
| `/poe2_interludes_guide.html`                      | 幕间攻略                           |
| `/poe2_endgame_guide.html`                         | 终局指南                           |
| `/poe2_crafting_codex.html`                        | 制作指南                           |
| `/market/`、`/market/editor`                       | 市集档案目录与编辑器               |
| `/atlas/`、`/atlas/editor/`                        | 异界天赋目录与编辑器、手机长图导出 |
| `/market/login`                                    | 站长登录                           |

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
    src/
      pages/             首页与站长收件箱页面组合
      components/        网站卡片、尺寸切换、表单与 SVG 插图
      data/              首页入口、功能要点和文案
      hooks/             导航偏好、个人网站与收件箱状态
      lib/               存档解析、校验与投稿请求
      styles/            首页样式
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
- 普通访客可读取公共档案；公共写入由服务端验证登录和请求来源。
- 管理密码使用 Worker Secret `ADMIN_PASSWORD`，不进入前端包或 GitHub。
- 登录 Cookie 为 HttpOnly、Secure、SameSite=Strict，作用于 `/market`；会话有效期 8 小时。
- 登录限速与会话记录存储在 D1。
- 本地档案、剧情进度保存在当前浏览器的 localStorage。GitHub 和 D1 不会自动备份这些本地数据，请使用页面提供的导出功能。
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

日常修改先进入 `preview` 分支，在独立预览站验收后再合并到 `main` 发布正式站。预览站使用独立 D1，详见 [预览与发布流程](docs/preview-workflow.md)。部署后检查首页、攻略、市集、天赋编辑器及站长登录。

D1 备份示例（备份目录不提交 Git）：

```sh
npx wrangler d1 export poe2-market --remote --output .local/poe2-market-backup.sql
```

普通版本回退可在 Cloudflare Deployments 选择已验证版本，或 Git revert 后重新自动部署。代码回退不会撤销数据库数据修改。本次合并保持表结构和存档格式；删除旧 Worker 不得删除原 D1 数据库。

## 来源与许可

剧情攻略基于 [domistae/poe2-leveling](https://github.com/domistae/poe2-leveling)，保留 `Copyright (c) 2026 domistae` 和 [MIT License](LICENSE)。第三方样式许可保留在 `apps/market/vendor`。图片、字体、游戏术语和第三方素材的权利归各自权利人，不能从代码许可推断其授权。

本项目为非官方玩家工具站，与 Grinding Gear Games 无隶属或背书关系。

## 首页导航与站长收件箱

首页按最爱、常用网站、工具目录分层，保留游戏背景与毛玻璃卡片。顶栏的图标按钮直接切换大、中、小三档：小卡保留名称、图标和语言，中卡增加简介与网址，大卡增加功能要点、分类与内置工具插画。尺寸与个人收藏保存在当前浏览器。

用户新增的网站信息另交站长查看，不自动公开；提交失败时可在首页的「待提交网站」区域重试。首页不显示后台链接或攻略作者署名，攻略来源与许可仍保留在本文件、攻略页面和许可证中。

普通访客的首页、市集与天赋页面不显示站长登录或管理入口。站长手动打开 `/market/login` 管理公共档案，或打开 `/market/navigation-admin` 查看投稿；未登录访问投稿后台会跳转到登录页，通过原有站长密码登录后返回。页面和 API 均由服务端校验会话。代码分层、存储边界和数据库迁移见 [首页导航说明](docs/navigation-home.md)。
