# 架构与修改入口

## 技术栈与模块边界

采用 React 19、Vite、TypeScript、React Router Data Mode、shadcn/Radix 基础组件和 Cloudflare Workers/D1。`apps/home`、`apps/market` 与 `packages/ui` 由 npm workspaces 管理，仍部署为单个 Worker。当前不需要为架构升级迁移 SSR、拆微服务或改数据库。

首页依赖方向为 `app → pages → features → 通用 components/types/shared → packages/ui`。按 Bulletproof React 的 feature 组织原则分离业务，而非复制模板的全部技术选型。

| 首页模块                       | 职责                                             |
| ------------------------------ | ------------------------------------------------ |
| `features/directory`           | 公共目录加载与缓存、搜索筛选、卡片与三层导航组合 |
| `features/personal-navigation` | 浏览器收藏、个人网站、偏好、备份和投稿重试       |
| `features/guestbook`           | 留言、表单与留言管理                             |
| `features/administration`      | 后台页签、公共目录编辑、投稿管理                 |
| `features/analytics`           | 事件上报、统计读取及展示                         |

每个 feature 内继续分 `components`、`hooks` 和 `lib`。页面只组合模块；业务间允许明确协作，例如目录组合个人收藏并上报点击。展示类型放 `src/types`，固定目录与 API 共用协议保留在应用的 `data` 和 `shared`。市集和天赋已有页面、控制器与模型边界，本轮不为目录名称一致而重写编辑器。

`npm run check:architecture` 解析静态导入、再导出和动态 import，阻止共享 UI 依赖应用、两个前端互相引用、首页通用层反向引用 feature/page/app、feature 引用 page/app/server。它纳入 `npm run check` 和 CI，不替代代码审查。

## 路由与共享控件

两套应用的 `src/app/router.tsx` 明确定义页面并按需加载：首页 `/`、后台 `/admin`，以及 `/market/`、`/market/editor/`、`/atlas/`。`app/route-feedback.tsx` 提供加载、失败重试和未匹配页面反馈。Data Mode 渐进接入现有 Vite/Worker，业务数据仍由 feature hooks 管理，将来可按需要逐页引入 loader/action。

跨应用保留完整文档导航，攻略和 SVG 天赋编辑器继续独立交付。旧 `/atlas/#plan=...` 转到 `/atlas/editor/#plan=...`，查询参数和 hash 保留。后台页面始终先经过服务端鉴权，客户端路由或拆包不是权限控制；公开页面不增加后台链接。

`@poe2-page/ui` 为源码形式的共享包，通过 `/button`、`/tabs`、`/dialog`、`/input`、`/textarea` 等子路径导入。复用已有 shadcn/Radix 实现，统一键盘交互与基础控件。市场旧组件路径保留兼容再导出，新代码优先使用共享包。

`packages/ui/src/styles/tokens.css` 统一控件颜色、边框、焦点和圆角；应用拥有背景、排版、卡片与业务布局。首页只引入 Tailwind theme/utilities，不使用 Preflight，以保留原有样式。首页对话框限制键盘焦点、支持 Escape 并恢复触发按钮焦点，点击遮罩不丢弃未提交内容。

## 两个前端，一个 Worker

根目录 `worker.ts` 将 `xinfei.li` 交给独立的 `apps/portal`，将 `/market` 与 `/atlas` 交给市集服务；其余路径交给首页与攻略静态资源。两套前端独立构建，统一由 `scripts/assemble.mjs` 组装。

`apps/portal/links.ts` 维护四个固定目标，`page.ts` 只负责 HTML，`styles.css` 独立维护外观，`worker.ts` 处理 GET/HEAD、响应头与旧深链接。xinfei.li 入口页不运行 React 或统计脚本；根路径和 `/index.html` 返回四按钮入口，其他旧书签继续保持路径与查询参数跳转至 `poe2.page`。CSS 由组装脚本复制至 `/portal-assets/portal.css`。仅预览环境开放 `/xinfei/`，用于审查同一个视图；生产 `poe2.page/xinfei/` 返回 404。

市集产物放在 `dist/_market`，服务端适配资源路径，公开网址仍为 `/market/...` 和 `/atlas/...`。这样两个应用的 `index.html`、字体和脚本不会相互覆盖。`/_market` 不作为公开入口。

## 前端依赖方向

- `pages`：组合页面与组件，使用控制器 Hook。不要直接嵌入大型数据字典或整段样式。
- `components`：可复用的界面。业务组件与通用 UI 分开。
- `hooks`：管理加载、保存、状态、确认操作和浏览器生命周期，不返回整页 JSX。
- `lib`：数据校验、存储与转换逻辑。尽可能保持纯函数以便独立测试。
- `data`：首页文案、导航、词条、天赋索引、筛选配置和示例档案。
- `styles`：页面或共享样式。动态位置等确需运行时计算的样式仍由对应组件设置。

已有天赋编辑器是独立 SVG 页面：`public/atlas/index.html` 是视图，`style.css` 是样式，`data.js` 是地图数据，`plan.js` 是模型，`app-v2.js` 是交互，`archive-ui.js` 和 `image-export-ui.js` 负责各自界面。`image-export.js` 独立负责图像生成。旧 `app.js` 保留来源，但不由页面加载。

## 后端边界

根 `worker.ts` 负责应用分流、静态命名空间和 preview 响应；`apps/home/worker.ts` 负责首页与攻略资源。`apps/home/server/admin-page.ts` 持有后台页面鉴权、别名规范化与私有响应头。`apps/home/server/api-router.ts` 编排目录、投稿、统计和留言 API，由市场 Worker 委托；保留既有 `/market/api/...` 地址，每个 handler 仍检查方法、来源、权限与输入。

`apps/market/server/market-worker.ts` 分发其余请求并处理统一错误。`auth.ts` 管理会话验证；`routes/auth-routes.ts` 处理登录、退出及限速；`routes/market-api.ts` 处理市集数据；天赋 API 复用 `src/lib/atlas-api.ts`；`routes/assets.ts` 处理公开资源路径。登录 HTML 与 CSS 分别位于 `server/views/login-page.ts` 和 `public/login.css`。

## 改哪里

| 修改内容             | 主要入口                                                   |
| -------------------- | ---------------------------------------------------------- |
| 首页卡片文案及链接   | `apps/home/data/navigation.ts`                             |
| 首页版式             | `apps/home/src/pages/Home.tsx`                             |
| 首页卡片与筛选       | `apps/home/src/features/directory`                         |
| 收藏、个人网站、备份 | `apps/home/src/features/personal-navigation`               |
| 共享基础控件         | `packages/ui/src/components`                               |
| 插图、通用图标       | `apps/home/src/components`                                 |
| 市集目录布局         | `apps/market/src/pages/MarketDirectory.tsx`                |
| 分组、排序、保存操作 | 对应 `apps/market/src/hooks` 模块                          |
| 市集编辑控件         | `apps/market/src/components/market`                        |
| 字段校验与存档格式   | `apps/market/src/lib/archive-data.ts`、`atlas-archives.ts` |
| 词条字典与筛选选项   | `apps/market/src/data`                                     |
| 攻略结构             | 先阅读 `guide-architecture.md`                             |
| 站点域名与数据库绑定 | 根目录 `wrangler.json`                                     |

格式由 Prettier 固定，Git 换行使用 LF。依赖由根目录锁文件固定，干净环境使用 `npm ci`。

本轮架构迁移不修改 URL、API JSON、D1 schema、目录 ID、浏览器存储键或攻略步骤 ID。
