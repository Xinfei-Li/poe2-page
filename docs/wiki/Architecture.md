# 架构导览与攻略改造

项目包含 `apps/home` 和 `apps/market` 两个前端，共用根目录 `worker.ts` 与 `wrangler.json`。构建后由 `scripts/assemble.mjs` 组装到 `dist`，静态资源与 API 统一从一个 Worker 提供。正式与预览使用独立 D1。

## 先找对应入口

| 修改内容                       | 入口或权威说明                                                      |
| ------------------------------ | ------------------------------------------------------------------- |
| 首页布局                       | `apps/home/src/pages/Home.tsx`                                      |
| 网站卡片、筛选、留言与后台组件 | `apps/home/src/components`                                          |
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
