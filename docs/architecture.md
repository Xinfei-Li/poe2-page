# 架构与修改入口

## 技术栈与模块边界

采用 React 19、Vite、TypeScript、React Router Data Mode、shadcn/Radix 基础组件和 Cloudflare Workers/D1。`apps/home` 与 `packages/ui` 由 npm workspaces 管理，搭配 `apps/portal` 静态入口页统一部署为单个 `poe2-page` Worker。原「市集存档」「异界天赋」「开荒指南」已独立拆分为 3 个单独项目（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`），线上采用方案 A 通过 Cloudflare Worker Routes 接管各自原路径，实现代码完全分离且原网址与浏览器存档零中断。

首页依赖方向为 `app → pages → features → 通用 components/types/shared → packages/ui`。

| 首页模块                       | 职责                                             |
| ------------------------------ | ------------------------------------------------ |
| `features/directory`           | 公共目录加载与缓存、搜索筛选、卡片与三层导航组合 |
| `features/personal-navigation` | 浏览器收藏、个人网站、偏好、备份和投稿重试       |
| `features/guestbook`           | 留言、表单与留言管理                             |
| `features/administration`      | 后台页签、公共目录编辑、投稿管理                 |
| `features/analytics`           | 事件上报、统计读取及展示                         |

每个 feature 内继续分 `components`、`hooks` 和 `lib`。页面只组合模块；展示类型放 `src/types`，固定目录与 API 共用协议保留在 `apps/home/data` 和 `apps/home/shared`。

`npm run check:architecture` 解析静态导入、再导出和动态 import，阻止共享 UI 依赖应用、首页通用层反向引用 feature/page/app、feature 引用 page/app/server。它纳入 `npm run check` 和 CI，不替代代码审查。

## 路由与共享控件

`apps/home/src/app/router.tsx` 按需加载首页 `/` 与后台 `/admin`，`app/route-feedback.tsx` 提供加载、失败重试和未匹配页面反馈。后台页面始终先经过服务端鉴权，公开页面不增加后台链接。

`@poe2-page/ui` 为源码形式的共享包，通过 `/button`、`/tabs`、`/dialog`、`/input`、`/textarea` 等子路径导入。`packages/ui/src/styles/tokens.css` 统一控件颜色、边框、焦点和圆角；应用拥有背景、排版、卡片与业务布局。

## 后端边界与多 Worker 隔离

根 `worker.ts` 将 `xinfei.li` 交给独立的 `apps/portal`，将主站请求交给 `apps/home/worker.ts`；对已拆出的 `/market/*`、`/atlas/*` 与攻略页面路径直接返回 404（线上由各独立项目的 Cloudflare Worker Routes 优先接管）。

`apps/home/server/` 独立维护全部服务端逻辑：

- `auth.ts`、`auth-routes.ts`、`login-page.ts`：站长登录（`/login`、`/logout`，独立 Cookie `poe2_admin_session`）与限速。
- `admin-page.ts`：后台页面鉴权、`/admin/` 规范化与私有响应头。
- `api-router.ts`、`navigation-api.ts`、`navigation-catalog-api.ts`、`navigation-analytics.ts`、`guestbook-api.ts`：全部主站接口统一位于 `/api/navigation/*` 与 `/api/guestbook*`，每个 handler 检查方法、来源、权限与输入。
- `schema.sql`：本地测试与新环境初始化表结构。

`apps/portal/links.ts` 维护入口目标，`page.ts` 输出静态 HTML，`styles.css` 由 `scripts/assemble.mjs` 复制至 `dist/portal-assets/portal.css`。仅预览环境开放 `/xinfei/`，正式 `poe2.page/xinfei/` 返回 404。

## 前端依赖方向

- `pages`：组合页面与组件，使用控制器 Hook。
- `components`：可复用界面；通用 UI 放 `packages/ui`。
- `hooks`：管理加载、保存、状态与浏览器生命周期，不返回整页 JSX。
- `lib`：数据校验、存储与纯逻辑函数。
- `data`：固定目录、筛选配置等静态数据。
- `styles`：页面或共享样式。

## 改哪里

| 修改内容             | 主要入口                                             |
| -------------------- | ---------------------------------------------------- |
| 首页卡片文案及链接   | `apps/home/data/navigation.ts`                       |
| 首页版式             | `apps/home/src/pages/Home.tsx`                       |
| 首页卡片与筛选       | `apps/home/src/features/directory`                   |
| 收藏、个人网站、备份 | `apps/home/src/features/personal-navigation`         |
| 留言板与后台管理     | `apps/home/src/features/guestbook`、`administration` |
| 主站 API 与登录鉴权  | `apps/home/server/`                                  |
| 共享基础控件         | `packages/ui/src/components`                         |
| `xinfei.li` 入口页   | `apps/portal/`                                       |
| 站点域名与数据库绑定 | 根目录 `wrangler.json`                               |

格式由 Prettier 固定，Git 换行使用 LF。依赖由根目录锁文件固定，干净环境使用 `npm ci`。
