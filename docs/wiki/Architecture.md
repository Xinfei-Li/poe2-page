# 架构导览

本页面向维护者说明 `poe2-page` 目录分层与修改入口，完整契约见 [docs/architecture.md](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/architecture.md)。

项目采用 React 19 + Vite + TypeScript、React Router Data Mode、shadcn/Radix 共享组件（`packages/ui`）与 Cloudflare Workers/D1。原「市集存档」「异界天赋」「开荒指南」已独立拆分至 `poe2-market`、`poe2-atlas`、`poe2-leveling-guide` 三个独立项目，线上通过 Cloudflare Worker Routes 接管各自原路径。

## 模块与入口

| 模块                 | 位置                                                       |
| -------------------- | ---------------------------------------------------------- |
| 首页与后台前端       | `apps/home/src`（`app` / `pages` / `features` / `styles`） |
| 首页数据与共用校验   | `apps/home/data`、`apps/home/shared`                       |
| 首页 API、登录与鉴权 | `apps/home/server`（`/api/*`、`/login`、`/logout`）        |
| 共享基础 UI 组件     | `packages/ui`                                              |
| `xinfei.li` 入口页   | `apps/portal`                                              |
| 根路由与部署配置     | `worker.ts`、`wrangler.json`                               |

依赖方向固定为 `app -> pages -> features -> 通用层 -> packages/ui`，由 `npm run check:architecture` 自动守卫。
