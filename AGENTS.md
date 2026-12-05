# 开发约定

## 按需入口

以本文件开工，只读改动模块的必要小节，不全量通读：

- 首页：`docs/navigation-home.md` 对应业务。
- 模块边界：`docs/architecture.md` 的「前端依赖方向／后端边界／改哪里」。
- 检查、提交、文档维护：`docs/wiki/Development.md` 对应步骤；发布、迁移、回退再查 `docs/wiki/Deployment.md`。

默认检索排除 `docs/navigation-research-*.md` 与 `docs/wiki/Preview-review.md`；历史任务再定向读取。

## 不变约束

- 根目录运行命令；唯一生产 Worker 配置为根目录 `wrangler.json`。
- 首页业务在 `src/features`，路由在 `src/app`，基础控件在 `packages/ui`；共享 UI 不得反向引用业务。页面只组合，组件／状态请求／纯逻辑／固定数据／样式分别放 `components`／`hooks`／`lib`／`data`／`styles`。
- 后端鉴权、路由处理、登录视图分开，服务端逻辑放 `apps/home/server`，前后端共用契约放 `apps/home/shared`；公共写入必须服务端校验身份和来源。
- 保持既有外观、业务规则、稳定 ID、存储键与存档格式。
- 原「市集存档」「异界天赋」「开荒指南」已独立拆分为单独项目（采用方案 A 同域名 Cloudflare Worker Routes 隔离路由）；本站不承载 `/market/*`、`/atlas/*` 与攻略页面，API 与登录统一在 `/api/*`、`/login`、`/logout`。
- 不直接改 `dist`；改源文件后重建。
- 密钥仅放 Cloudflare Secrets 或未跟踪的 `.dev.vars`，备份放未跟踪的 `.local`；不得提交密钥、本地库、备份或临时预览。
- 不删除或放宽测试以消除失败；补充实际行为回归用例。
- 开发跑最小相关检查，整合由单一负责人统一执行；同一 SHA 共享结果，仅新改动、失败或证据缺口触发相关重跑。纯文档只验格式、引用及约定一致性。
- 自动浏览器验收只用脚本生成的本地环境，禁止指向正式站或线上数据库。
- 当前为单正式环境，不创建云端 `preview` 环境。仅本地预览不得推送／部署；按授权推送功能分支并通过 PR 评审，上传 GitHub 不等于获准合并 `main` 或正式发布。遵循 Development 与 Deployment 的实际流程。
- 公开仓库只保存产品交付内容及必要的构建、使用、测试说明；个人开发过程、提示词、内部交接、Skill 与私有证据存放独立私有仓库，不复制私有仓库历史到公开仓库。
