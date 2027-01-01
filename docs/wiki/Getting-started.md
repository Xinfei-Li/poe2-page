# 开发运行

## 环境准备

推荐 Node.js 24（见 `.node-version`）。[Astro 支持 Node.js 22.23.4 及以上的偶数主版本](https://docs.astro.build/en/install-and-setup/#prerequisites)。在仓库根目录使用 npm，干净环境用 `npm ci` 按根目录的 `package-lock.json` 安装依赖。

```sh
npm ci
npm run dev
```

`npm run dev` 先运行 `scripts/prepare-cms.mjs` 准备 CMS 供应商文件，再启动 Astro 开发服务器，地址为 `http://localhost:8816`。本项目没有数据库，也不需要初始化本地 D1。

## 本地编辑目录

公共目录直接保存在 `src/data/sites.json` 与 `src/data/navigation.json`。可以在一次性 Git 副本中用 Chromium 打开本机 `/admin/`，选择 **Work with Local Repository** 并授权副本根目录，保存后用 `git diff` 核对 JSON。远程 GitHub 登录需要 OAuth 配置，本地开发通常不需要；不要把真实密钥写进源码、截图、测试或文档，需要时放在未跟踪的 `.dev.vars`。

## 常用命令

| 命令                                                              | 用途                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------- |
| `npm run format` / `npm run format:check`                         | 格式化或只检查格式                                      |
| `npm run typecheck`                                               | `astro check` 严格类型检查                              |
| `npm test`                                                        | 单元、路由与数据契约测试                                |
| `npm run build`                                                   | 构建到根目录 `dist`                                     |
| `npm run check`                                                   | 类型检查、单元测试和构建                                |
| `npm run test:e2e`                                                | 使用已构建产物启动本地 Worker 并运行 Playwright 验收    |
| `node --experimental-strip-types scripts/validate-navigation.mjs` | 校验目录 JSON 的结构、唯一性与隐私边界                  |
| `npx wrangler deploy --dry-run`                                   | 生产 Worker 打包干跑，不上传                            |
| `node scripts/smoke.mjs <网址>`                                   | 对指定站点做只读 GET 冒烟检查（正式站发布后的只读验收） |

首次运行浏览器验收前安装 Chromium：

```sh
npx playwright install --with-deps --only-shell chromium
npm run check
npm run test:e2e
```

浏览器验收默认占用本机 `8798` 端口（可用 `E2E_PORT` 改），不会复用端口上已有的服务。详情见 [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance)。

## 可以提交哪些文件

提交本次相关的源码、必要测试、文档和有意变更的根目录锁文件。不提交 `node_modules`、`dist`、`public/admin/vendor`、`.wrangler`、`test-results`、日志、密钥或临时预览；`.local` 用于未跟踪的备份和临时文件。上线使用 [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)。
