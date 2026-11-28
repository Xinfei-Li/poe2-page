# 架构导览与攻略改造

用户已于 2026-11-28 批准检查通过后，将本页的架构升级与 xinfei.li 入口调整一并发布正式站。最终部署状态、提交 SHA 和验收证据见 [评审与发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review) 及关联 PR。

项目采用 React + Vite + TypeScript、React Router Data Mode、shadcn/Radix 共享组件与 Cloudflare Workers/D1。`apps/home` 和 `apps/market` 共用 `packages/ui`，由 npm workspaces 管理，构建后仍组装为一个 Worker；正式与预览使用独立 D1。

首页分为目录、个人导航、留言、管理和统计五个 feature，各自再分组件、状态和逻辑。页面负责组合，路由按需加载，公共首页不预先加载后台页面。共享控件统一交互和主题变量，背景、毛玻璃与卡片布局仍由应用维护。自动依赖检查防止公共组件反向依赖业务模块。

`apps/portal` 的链接数据、HTML、CSS、请求处理分别维护，提供 `xinfei.li` 的四按钮入口。仅导航入口调整，三个工具仍在 `poe2.page` 的原路径运行。代码与域名约定见 [独立入口](https://github.com/Xinfei-Li/poe2-page/wiki/Portal)。

## 先找对应入口

| 修改内容                       | 入口或权威说明                                                      |
| ------------------------------ | ------------------------------------------------------------------- |
| 首页布局                       | `apps/home/src/pages/Home.tsx`                                      |
| 网站卡片、筛选、留言与后台组件 | `apps/home/src/features`                                            |
| 路由、加载失败反馈             | 两套应用的 `src/app`                                                |
| 共享按钮、表单、弹窗与主题变量 | `packages/ui/src`                                                   |
| 卡片外观                       | `apps/home/src/styles/home.css`、`website-card-accents.css`         |
| 默认公共网站数据               | `apps/home/data/navigation.ts`；日常维护优先使用站长后台            |
| 公共目录、投稿、统计与留言 API | `apps/home/server` 和 `apps/home/shared`                            |
| 市集与天赋                     | `apps/market/src`、`apps/market/server`、`apps/market/public/atlas` |
| 剧情章节、清单、样式与进度     | `apps/home/guides`                                                  |

具体依赖方向、路由和目录职责只在 [架构契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/architecture.md) 维护。公共目录 ID、D1 覆盖规则、API、投稿边界和迁移细节只在 [首页导航契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-home.md) 维护。

## 剧情攻略为后续重构保留的边界

攻略已按 `pages`、`data`、`styles`、`scripts`、`assets` 与 `reference` 分开，章节清单统一管理输出网址与存储键。当前没有预先决定新的攻略内容结构。

下一次可以先确定章节导航、内容分区和手机布局，再拆共享导航及章节容器，逐章迁移正文。若改为 JSON 或 Markdown 驱动，渲染方式可以变化，但稳定步骤 ID 与存储键需保持兼容。

动手前阅读 [剧情攻略兼容契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/guide-architecture.md)。它是网址、`storageKey`、`data-step`、进度导入导出、主题、字号以及 DOM 事件约定的唯一依据，并说明历史重复步骤 ID 的限制。确实需要改变这些契约时，先定义迁移方案并补测试，再更新基线，不能通过改编号使旧进度对应到错误步骤。

## 生成文件

不要直接修改 `dist`、生成的 `archive-store.js` 或 `guide-config.js`。修改源数据和生成逻辑后重新构建。根目录锁文件统一固定依赖，唯一生产配置是根目录 `wrangler.json`。
