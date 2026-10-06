# 架构与修改入口

## 两个前端，一个 Worker

根目录 `worker.ts` 先处理旧域名跳转，再把 `/market` 与 `/atlas` 交给市集服务；其余路径交给首页与攻略静态资源。两套前端独立构建，统一由 `scripts/assemble.mjs` 组装。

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

`server/market-worker.ts` 只分发请求和处理统一错误。`auth.ts` 管理会话验证；`routes/auth-routes.ts` 处理登录、退出及限速；`routes/market-api.ts` 处理市集数据；天赋 API 复用 `src/lib/atlas-api.ts`；`routes/assets.ts` 处理公开资源路径。登录 HTML 与 CSS 分别位于 `server/views/login-page.ts` 和 `public/login.css`。

## 改哪里

| 修改内容             | 主要入口                                                   |
| -------------------- | ---------------------------------------------------------- |
| 首页卡片文案及链接   | `apps/home/data/navigation.ts`                             |
| 首页版式             | `apps/home/src/pages/Home.tsx`                             |
| 首页卡片或插图       | `apps/home/src/components`                                 |
| 市集目录布局         | `apps/market/src/pages/MarketDirectory.tsx`                |
| 分组、排序、保存操作 | 对应 `apps/market/src/hooks` 模块                          |
| 市集编辑控件         | `apps/market/src/components/market`                        |
| 字段校验与存档格式   | `apps/market/src/lib/archive-data.ts`、`atlas-archives.ts` |
| 词条字典与筛选选项   | `apps/market/src/data`                                     |
| 攻略结构             | 先阅读 `guide-architecture.md`                             |
| 站点域名与数据库绑定 | 根目录 `wrangler.json`                                     |

格式由 Prettier 固定，Git 换行使用 LF。依赖由根目录锁文件固定，干净环境使用 `npm ci`。
