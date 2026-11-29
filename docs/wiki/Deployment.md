# 预览与正式发布

## 环境

| 环境 | 分支      | Worker              | 数据库              | 网址                                           |
| ---- | --------- | ------------------- | ------------------- | ---------------------------------------------- |
| 正式 | `main`    | `poe2-page`         | `poe2-market`       | [poe2.page](https://poe2.page)                 |
| 预览 | `preview` | `poe2-page-preview` | `poe2-page-preview` | [preview.poe2.page](https://preview.poe2.page) |

根目录 `wrangler.json` 的默认配置发布正式站，`env.preview` 发布预览站。两个环境的 D1、会话及浏览器本地存档互相独立。预览页面可公开访问，但返回禁止搜索收录的响应头和 robots.txt；禁止收录不等于访问控制。

用户已于 2026-11-28 批准检查通过后，将架构升级与入口调整一并发布正式站。授权范围不代替部署结果；最终部署状态、提交 SHA 和验收结果见 [评审与发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review) 及关联 PR。

`xinfei.li` 继续绑定正式 `poe2-page` Worker，本轮将其根路径改为四按钮入口，无需另建 Worker 或数据库。其同一视图仅在预览环境的 `/xinfei/` 开放，正式 `poe2.page/xinfei/` 不提供此预览别名。正式切换后还运行 `npm run smoke:portal -- https://xinfei.li/`；三个工具原路径继续纳入全站只读 smoke。说明见 [独立入口](https://github.com/Xinfei-Li/poe2-page/wiki/Portal)。

## 每次上传与发布的顺序

1. 从最新 `main` 创建功能分支，修改源码和对应文档，完成本地预览。
2. 运行 `npm run check:all` 和两个环境的部署干跑。攻略改动必须保留旧进度兼容性；完整覆盖见 [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance)。
3. 审查实际差异与暂存区，确认只包含本次源码、必要测试和文档，没有密钥、数据库、备份、生成文件或临时预览。创建清楚的提交记录并推送功能分支。
4. 创建到 `preview` 的 PR，说明问题、最终行为、验证结果与截图；用户要求记录的选择过程也写清楚。确认当前提交的 GitHub 检查通过。有数据库迁移时，先备份预览 D1 并执行尚未安装的迁移。
5. 合并 PR 到 `preview`，等待该提交的 GitHub 检查和 Cloudflare 预览部署成功，再执行预览只读 smoke。不能用旧提交成功或“正在运行”代替本次通过。
6. 在用户授权的发布范围内，预览验收后创建 `preview` 到 `main` 的 PR。如果本轮只交付云端预览，则在预览评审处停止，待用户明确要求正式发布后再继续。需要数据库迁移时，先备份并迁移正式 D1；检查通过后合并，触发正式自动部署。
7. 等待正式提交的检查和部署成功，运行正式只读 smoke。保留提交、PR、部署版本、验收结果和可回退版本。
8. 将已合并的 `docs/wiki` 内容发布到 GitHub Wiki。正文只在主仓库维护，Wiki 发布不能包含尚未合并的草稿。用户授权发布预览文档时，可在第 5 步后发布已合并到 `preview` 的内容，并明确标注预览范围、用户评审状态及正式站未更新。

用户明确要求仅本地预览时，停在本地，不推送或部署。明确要求上传 GitHub 并提供云端预览时，可按流程推送功能分支、合并 `preview` 并部署预览；这不自动授权更新 `main` 或正式站。当前未配置强制分支保护，执行者仍需逐步确认。分支与提交流程的项目规则见 [开发规范](https://github.com/Xinfei-Li/poe2-page/wiki/Development)。

```sh
npm run check:all
npm run deploy:check
npm run deploy:preview:check
```

线上验收不创建卡片、不改排序、不删除数据、不提交模拟推荐、留言、回复或统计事件。写入交互在一次性本地 Worker/D1 中验收。自动浏览器测试不能改为线上预览或正式地址。

## Cloudflare Builds 配置

两个 Worker 连接同一 GitHub 仓库，分别选择自己的部署分支，不启用其他分支的自动预览。

| 配置              | 正式 Worker                | 预览 Worker                         |
| ----------------- | -------------------------- | ----------------------------------- |
| Production branch | `main`                     | `preview`                           |
| Root directory    | `/`                        | `/`                                 |
| Build command     | `npm run check:cloudflare` | `npm run check:cloudflare`          |
| Deploy command    | `npx wrangler deploy`      | `npx wrangler deploy --env preview` |
| 构建环境变量      | `NODE_VERSION=24`          | `NODE_VERSION=24`                   |

平台安装依赖后执行代码检查和自动浏览器验收，通过后才部署。GitHub 的 `Validate website` 另外运行检查、浏览器验收与两个部署干跑；该工作流不持有 Cloudflare 部署密钥。

构建日志只能证明对应提交的状态。Cloudflare Builds 不执行数据库迁移，迁移须在部署新代码前完成。来源配置以仓库文件和 Worker → Settings → Builds 为准。

## 数据库备份与迁移

新本地环境使用 `apps/home/server/schema.sql` 初始化。已有线上数据库按编号执行缺失迁移，不能用旧初始化或重置脚本覆盖。

首页导航迁移表、依赖关系和完整 PowerShell 示例只在 [导航迁移契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-home.md#数据库迁移与发布) 维护。每次确认备份和迁移成功后再继续，记录已执行状态，不把迁移当作每次部署的初始化步骤。

完整 SQL 备份示例：

```powershell
$releaseBackupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
New-Item -ItemType Directory -Force .local | Out-Null

# 先备份预览，再执行该环境缺失的迁移
npx wrangler d1 export poe2-page-preview --env preview --remote --output ".local/preview-$releaseBackupStamp.sql"

# 预览验收后，正式环境迁移前再单独备份
npx wrangler d1 export poe2-market --remote --output ".local/production-$releaseBackupStamp.sql"
```

站长后台导出的目录 JSON 仅含当前有效目录，不含删除标记、推荐、私人收藏、留言、统计或密钥，不能代替全库 SQL 备份。备份文件不提交 Git。

## 线上只读检查

```sh
npm run smoke -- https://preview.poe2.page
npm run smoke -- https://poe2.page
```

脚本仅发送 GET，检查页面与资源、公共档案、公共目录、已公开留言和匿名权限边界。不执行页面 JavaScript，不登录，不发送统计或留言。

它检查旧后台地址到 `/admin` 的 303 跳转、匿名后台到登录页的跳转，以及目录、推荐、统计和留言管理 API 对匿名访问返回 403。完整检查范围见 [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance)。

## 首次配置与手动维护

需要通过 CLI 操作 Cloudflare 时先运行 `npx wrangler login`。新 Worker 必须独立设置 `ADMIN_PASSWORD`，不能读取旧 Worker Secret 明文。正式与预览密码分别设置，不复用：

```sh
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put ADMIN_PASSWORD --env preview
```

本地预览使用本机模拟数据库：

```sh
npx wrangler d1 execute DB --env preview --local --file apps/home/server/schema.sql
npm run dev:preview
```

仅在新建或恢复预览数据库时可远程初始化，不能把命令改成正式环境：

```sh
npx wrangler d1 execute DB --env preview --remote --file apps/home/server/schema.sql
```

`npm run deploy:preview` 与 `npm run deploy` 是手动发布命令，都会实际部署。日常发布优先遵循上述 PR 和自动部署流程；手动维护仍需使用已验证提交、正确环境和发布后 smoke。

## 回退

可在 Cloudflare Deployments 选择已验证版本，或对错误提交执行 Git revert，再按同样的预览、检查和正式发布流程上线。记录回退目标与原因。

代码回退不会撤销数据库修改。目录覆盖、删除标记、统计、留言和回复仍在 D1 中；例如 `0005` 写入的去重标记不会随代码回退消失。数据库恢复需单独核对备份和数据影响，不能把覆盖数据库当作普通代码回退。删除旧 Worker 时不得连带删除仍在使用的 D1。
