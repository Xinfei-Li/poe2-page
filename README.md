# PoE2.page

PoE2.page 流放之路 2（Path of Exile 2）玩家导航站，采用 Astro 7、Sveltia CMS（GitHub OAuth）、轻量原生客户端脚本与 Cloudflare Workers 构建。原「市集存档」「异界天赋」「开荒指南」均已归档并与 `poe2.page` 解绑；主站对这些旧路径统一返回 404，不再有其他 Worker 接管 `poe2.page` 的任何路径。详细分层见 [架构契约](docs/architecture.md) 与 [迁移契约](docs/astro-sveltia-migration.md)。

## 线上入口

首页顶栏提供[攻略一图流](https://guides.poe2.page/)和[关于本站](https://poe2.page/#about)两个导航入口。

- [PoE2.page](https://poe2.page)：玩家常用网站导航、默认按六种常规用途分组并按四档推荐（站长推荐／首选／好用／备选）排序的目录、区服／站长推荐／用途快捷筛选与统一「更多」面板、本机收藏与卡片尺寸（`poe2.page.navigation.v1`）以及静态联系作者弹窗；站长通过 `/admin/`（Sveltia CMS）维护 `src/data/sites.json`。
- [GitHub Wiki](https://github.com/Xinfei-Li/poe2-page/wiki)：使用、开发、内容维护与发布说明。
- 数据：目录与站点配置存放在 `src/data/*.json`。新增站点填写加入日期（`addedAt`，后台默认当天），后台表格可查看日期并按新旧排序，含当天的 14 天内由访问者浏览器显示 NEW。每次构建前都会完整校验，坏数据不会上线。每周的[死链周报](https://github.com/Xinfei-Li/poe2-page/issues?q=is%3Aissue+in%3Atitle+%E6%AD%BB%E9%93%BE%E5%91%A8%E6%8A%A5)列出失效链接，详见[站长管理](https://github.com/Xinfei-Li/poe2-page/wiki/Administration)。
- 后台：桌面表格显示名称、加入日期、主用途、分类、用途主题、语言、隐藏状态、完整网址和推荐档位。在「目录顺序」下拖动标题旁可用的手柄，再保存排序。点击标题编辑。主用途筛选与搜索、状态筛选放在一起。编辑页先填常用信息，再维护点评、日期和卡片展示，稳定 ID 与高级展示设置放在末尾；左编右览、默认只看隐藏和批量公开继续可用。

「封号风险」分类默认隐藏，仅在「更多」底部主动开启后显示，不参与推荐档位；收录须经站长批准，规则见[站长管理](https://github.com/Xinfei-Li/poe2-page/wiki/Administration)。

## 本地开发与检查

推荐 Node.js 24（见 `.node-version`），最低支持 22.23.4。其他版本要求见[开发运行](docs/wiki/Getting-started.md)。

```sh
npm ci
npm run dev
```

常用检查命令：

```sh
node --experimental-strip-types scripts/validate-navigation.mjs   # npm run build 也会先执行
npm run format:check
npm run check
npm run test:e2e   # 先执行 npx playwright install --with-deps --only-shell chromium
npx wrangler deploy --dry-run
```

## 部署与运维

国内提速实验已结束并拆除。主站仅服务 `poe2.page`，本地开发保留明确的回环地址例外。

- 仅维护单正式环境（`main` → `poe2-page` Worker → `poe2.page`），不启用云端 preview。
- 主站分享图为 `public/og-image.png`（1200×630）；安装 Playwright Chromium 与微软雅黑后运行 `node scripts/generate-og-image.mjs` 重出（其他中文字体可用 `OG_FONT_FAMILY` 指定），该资源已由主站提供。
- 必需的 GitHub OAuth 配置与只读验收步骤见 [正式发布说明](docs/wiki/Deployment.md)。
