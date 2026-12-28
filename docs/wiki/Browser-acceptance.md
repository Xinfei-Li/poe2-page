# 自动浏览器验收

浏览器验收使用 Playwright Chromium，在桌面（1280×800）和手机（390×844、触屏）两个项目下运行真实页面操作，补充单元与路由测试。手机项目是浏览器模拟，不等于实机 Safari 验收。

## 本地运行

```sh
npm ci
npx playwright install --with-deps --only-shell chromium
npm run check
npm run test:e2e
```

`scripts/e2e-server.mjs` 在缺少 `dist/server/wrangler.json` 时先构建，再用 `wrangler dev` 在 `http://127.0.0.1:8798` 启动本地 Worker（可用 `E2E_PORT` 改端口）；设置 `--infer-origin-from-routes false` 保留请求 Host，避免测试请求被改写为生产路由域名。端口被占用时直接失败，不复用未知服务。修改源码后先重新 `npm run build`，否则验收读取的是旧产物。

单个文件可重复运行以检查稳定性，例如：

```sh
npx playwright test e2e/cms-sites.spec.ts --repeat-each=10
```

同一时间只运行一组验收：并行的两组会互相清空 `test-results` 目录。失败时查看 `test-results` 中的截图、`error-context.md` 与 trace（`npx playwright show-trace <trace.zip>`）。

## 隔离与数据边界

- 每个测试使用新的浏览器上下文，本地存档互相隔离。
- CMS 本地编辑用例在浏览器的 OPFS 中生成一次性仓库副本，由夹具代替系统目录选择器；该夹具在页面重载时总会清除已保存的目录授权，所以重载后要重新点击 **Work with Local Repository**。
- GitHub 后端用例把 CMS 的 `api_root` 指向本地 `/fixture`，由路由夹具返回目录内容；OAuth 握手同样在本地模拟。
- 验收只访问脚本启动的本地 Worker，不连接正式站，也不写入任何线上数据。

## 覆盖范围

- `home-and-cms.spec.ts`：顶栏仅显示「攻略一图流」「关于本站」两个导航入口、攻略链接地址与打开方式、关于本站锚点跳转和 320px、390px、1280px 布局、首页目录、区服/用途/语言/标记组合筛选与清除、推荐档位悬停说明、档位排序与编辑顺序切换、无每日推荐区块、旧 `poe2.page.navigation.v1` 本地存档读取与收藏、卡片尺寸、联系作者弹窗（静态渠道，无表单）、`/admin/` 加载与 OAuth 握手夹具、`poe2.page` 域名边界与退役路由 404。
- `directory-filters.spec.ts`：区服／站长推荐／语言组合筛选、逐项移除与清除、旧用途 URL 与本地存档兼容、更多面板键盘操作、390px 默认两行与 320–1440px 无溢出，以及 1440px／390px 默认和展开面板截图。外站点击先由 `expectSiteNavigation` 拦截。
- `card-dimensions.spec.ts`：大、中、小三档卡片在不同分组和搜索下保持尺寸。
- `card-footer.spec.ts`：静态首屏与客户端卡片的档位、语言标、状态图标及底栏空白均打开正确站点，外站响应由本地夹具拦截；同时检查键盘顺序、档位悬停说明（档位名、点评、客观标签）与收藏独立行为。
- `host-boundary.spec.ts`：请求只发往本地 Worker，通过变化 HTTP Host 验证主域名与回环访问正常，已退役测试域、子域及其他未知域名对页面、静态图和 CMS API 均返回 404 与 `Not found`。
- `site-purposes.spec.ts`：六大主用途分组、默认六项与独立展开、隐藏项不占名额、分隔线，以及 CMS 中的移组与组内排序。
- `cms-sites.spec.ts`：本地仓库中编辑、校验、公开所选、并发修改保护、推荐档位单选与新草稿档位、跨搜索与筛选的原位排序，以及欢迎页过渡回调晚到时编辑器仍能显示。
- `cms-github-tiers.spec.ts`：GitHub 后端冷启动与旧客户端缓存升级后，推荐档位列逐项显示并可排序，旧评分列不再出现。
- `cms-dates.spec.ts`：桌面表格显示加入日期，桌面列头与手机 Sort 菜单均支持日期升降序，默认隐藏筛选继续生效且查看排序不改写目录。
- `cms-inline-order.spec.ts`：普通列表手柄拖动、保存与取消、标题进入详情、手机触摸、分组边界和并发保护；GitHub 保存请求在本地拦截验证，禁止线上写入。
- `cms-layout.spec.ts`：九列表格、桌面与窄屏工具栏边界、常用字段顺序、点评默认展开与特点摘要折叠，以及已知区服、待核实值在普通编辑保存后保持不变，缺失区服继续使用原有待核实默认值。

以上描述验收范围，不表示某个提交已经全部通过；以该提交的实际报告为准。

## 自动运行

GitHub Actions 的 `Validate website` 在推送到 `main`、Pull Request 和手动触发时运行：目录 JSON 校验、格式检查、`npm run check`、浏览器验收与 `wrangler deploy --dry-run`。Playwright 报告、失败截图和 trace 作为 `browser-acceptance-report` 保留 7 天。

不增加自动重试来掩盖不稳定结果，不关闭必要断言或单纯加大超时使测试变绿。发生失败先查看报告，区分页面缺陷、测试前置错误和运行环境问题。例如 2026-12 的偶发失败最终定位为 Sveltia CMS 欢迎页过渡回调的时序缺陷（已在 `scripts/prepare-cms.mjs` 修补并加入确定性回归用例）以及重载后登录状态的测试竞态。

## 只读线上冒烟检查

`node scripts/smoke.mjs https://poe2.page` 只发送 GET，不启动浏览器或执行页面脚本：检查 `/` 与 `/admin/` 及其同源静态和动态导入资源、页面与 `/admin/config.yml` 不含 `client_secret`、退役路由（`/api/contact`、`/api/guestbook*`、`/xinfei/`、`/portal-assets/*`）返回 404、`/api/cms/auth` 返回 302 到 GitHub 或缺少配置时 fail-closed 503。三个归档子站已与 `poe2.page` 解绑，不再有其他 Worker 接管主站的任何路径；脚本要求线上与本地的 `/market/`、`/_market/`、`/atlas/`、`/poe2_leveling_guide.html`、`/poe2_crafting_codex.html` 均返回 404，且响应体精确为主站隔离逻辑的 `Not found`，拒绝重定向、首页回退或其他 Worker 页面内容。

本地回归 `tests/smoke.test.mjs` 使用随机端口的模拟服务，并以另一回环地址覆盖线上分支；验证正确 404 可通过、旧路径返回 200 或错误响应体会失败，以及线上非允许路径的 404 检查保持有效，不访问正式站。
