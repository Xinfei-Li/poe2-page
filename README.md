# Poe2.page · 流放之路 2 导航

PoE2.page 网站导航、个人收藏、站长管理与留言板，搭配 `xinfei.li` 独立入口页，由单一 Cloudflare Worker 托管。React 19、Vite、TypeScript 与 React Router 组织前端，shadcn/Radix 基础组件位于 `packages/ui`。原「市集存档」「异界天赋」「开荒指南」已独立拆分为单独项目。详细分层见 [架构契约](docs/architecture.md)。

## 网站入口

- [正式网站](https://poe2.page) · [预览网站](https://preview.poe2.page)
- [xinfei.li 入口预览](https://preview.poe2.page/xinfei/)：纯静态独立入口页。
- [GitHub Wiki](https://github.com/Xinfei-Li/poe2-page/wiki)：使用、开发、站长管理与发布说明。

## 本地上手

推荐 Node.js 24，最低版本 22.13；在仓库根目录执行：

```sh
npm ci
npx wrangler d1 execute poe2-market --local --file apps/home/server/schema.sql
npm run dev
```

打开终端显示的本地网址。修改源码后重新构建；提交前运行 `npm run check`，交互改动还需运行 `npm run check:all`。首次浏览器安装、完整命令和本地登录见 [开发运行](docs/wiki/Getting-started.md)。

## 文档导航

| 要做的事                       | 文档                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| 使用导航、收藏和留言板         | [网站使用](docs/wiki/Navigation.md)                                                      |
| 了解分层、代码规范和提交要求   | [开发规范](docs/wiki/Development.md)                                                     |
| 本地检查、预览、上传与上线     | [发布流程](docs/wiki/Deployment.md) · [浏览器验收](docs/wiki/Browser-acceptance.md)      |
| 管理公共卡片、推荐、留言和统计 | [站长管理](docs/wiki/Administration.md)                                                  |
| 了解项目架构与模块边界         | [架构导览](docs/wiki/Architecture.md) · [架构契约](docs/architecture.md)                 |
| 查阅界面选择与来源             | [设计决定](docs/wiki/Design-decisions.md) · [数据与许可](docs/wiki/Data-and-licenses.md) |

Wiki 的唯一编辑源在 [docs/wiki](docs/wiki/Home.md)，随代码一起审查，合并后发布；代码契约保留在 [docs](docs/architecture.md)。不在网页 Wiki 和仓库中分别维护两份正文。
