# 开发运行

## 环境准备

推荐 Node.js 24，项目最低版本为 22.13。使用 npm，并从仓库根目录执行命令。版本与依赖以根目录 `package.json`、`package-lock.json` 为准，干净环境使用 `npm ci`。

```sh
npm ci
npx wrangler d1 execute poe2-market --local --file apps/home/server/schema.sql
npm run dev
```

`npm run dev` 先构建完整站点，再启动本地 Worker；地址以 Wrangler 输出为准，通常为 `http://localhost:8787`。`--local` 初始化的是本机 D1，不修改线上数据库。日常开发无需部署。

该命令不持续构建前端。修改源码后另运行 `npm run build`，让本地 Worker 读取新产物；也可以停止后重新运行 `npm run dev`。不要直接编辑 `dist`。

## 本地站长登录

在根目录自行创建被 Git 忽略的 `.dev.vars`，设置 `ADMIN_PASSWORD` 为仅供本地使用的密码，然后重启本地 Worker。访问本地 `/admin` 完成登录。不要复制真实线上密码到源码、截图、测试或文档。

自动浏览器测试自行生成一次性配置和随机密码，不需要 `.dev.vars`。测试环境与手工开发数据分开。

## 常用命令

| 命令                           | 用途                             |
| ------------------------------ | -------------------------------- |
| `npm run format`               | 格式化源码与文档，会修改文件     |
| `npm run format:check`         | 只检查格式                       |
| `npm run typecheck`            | 严格 TypeScript 检查             |
| `npm test`                     | 功能、路由与兼容测试             |
| `npm run build`                | 组装全部页面到根目录 `dist`      |
| `npm run check`                | 格式、类型、测试和构建           |
| `npm run test:e2e`             | 使用已构建产物运行自动浏览器验收 |
| `npm run check:all`            | 完整检查加自动浏览器验收         |
| `npm run deploy:check`         | 正式环境部署干跑，不上传         |
| `npm run deploy:preview:check` | 预览环境部署干跑，不上传         |
| `npm run dev:preview`          | 构建并用预览配置启动本地 Worker  |

首次运行浏览器验收前安装 Chromium：

```sh
npx playwright install --with-deps --only-shell chromium
npm run check:all
```

自动验收独占本机 `8795` 端口；如果手工预览正在使用该端口，先停止对应预览服务。测试不会复用端口上的未知服务。详情见 [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance)。

## 可以提交哪些文件

提交本次相关的源码、必要测试、文档和有意变更的根目录锁文件。不提交 `node_modules`、`dist`、生成的 `archive-store.js`、本地数据库、日志、密码或临时预览。`.local` 用于未跟踪的备份和临时文件，不能替代正式文档。

上线使用 [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)，不要把本地初始化命令改成 `--remote` 后直接用于已有数据库。
