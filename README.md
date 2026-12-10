# PoE2.page

PoE2.page 流放之路 2（Path of Exile 2）玩家导航站，采用 Astro 7、Sveltia CMS（GitHub OAuth）、轻量原生客户端脚本与 Cloudflare Workers 构建。原「市集存档」「异界天赋」「开荒指南」与 `xinfei.li` 入口均已独立拆分为单独项目，本站仅托管 `poe2.page`。详细分层见 [架构契约](docs/architecture.md) 与 [迁移契约](docs/astro-sveltia-migration.md)。

## 线上入口

- [PoE2.page](https://poe2.page)：玩家常用网站导航、按六大用途分组的目录、本机收藏与卡片尺寸（`poe2.page.navigation.v1`）以及静态联系作者弹窗；站长通过 `/admin/`（Sveltia CMS）维护 `src/data/sites.json`。
- [xinfei.li](https://xinfei.li)：独立项目 `Xinfei-Li/xinfei-portal` 托管的四按钮静态入口页。
- [GitHub Wiki](https://github.com/Xinfei-Li/poe2-page/wiki)：使用、开发、内容维护与发布说明。

## 本地开发与检查

要求 Node.js 24（详见 `.node-version`）。

```sh
npm ci
npm run dev
```

常用检查命令：

```sh
node --experimental-strip-types scripts/validate-navigation.mjs
npm run format:check
npm run check
npm run test:e2e   # 先执行 npx playwright install --with-deps --only-shell chromium
npx wrangler deploy --dry-run
```

## 部署与运维

- 仅维护单正式环境（`main` → `poe2-page` Worker → `poe2.page`），不启用云端 preview。
- 必需的 GitHub OAuth 配置与只读验收步骤见 [正式发布说明](docs/wiki/Deployment.md)。
