# 开发约定

## 按需入口

以本文件开工，只读改动模块的必要小节，不全量通读：

- 模块边界与修改入口：`docs/architecture.md` 的「目录职责／后端边界与多 Worker 隔离／首页主用途与目录顺序」。
- 数据映射与路由契约：`docs/astro-decap-migration.md` 对应小节。
- 检查、提交、文档维护：`docs/wiki/Development.md` 对应步骤；发布、迁移、回退再查 `docs/wiki/Deployment.md`。

默认检索排除 `docs/navigation-research-*.md`、`docs/navigation-home.md`（旧 React/D1 架构记录）及 `docs/wiki/` 下的 `Preview-review.md`、`Site-review.md`、`Portal.md`；历史任务再定向读取。

## 不变约束

- 根目录运行命令；唯一生产 Worker 配置为根目录 `wrangler.json`。
- 页面在 `src/pages` 只做组合；组件／客户端脚本与纯逻辑／固定数据／样式分别放 `src/components`／`src/scripts`／`src/data`／`src/styles`。首页、客户端与 CMS 适配器共用 `src/scripts` 中的规则，不各自复制。
- 服务端逻辑放 `src/server`（Worker 入口、域名边界、OAuth、目录 Schema），Astro API 路由仅在 `src/pages/api/cms`；任何写入必须服务端校验身份和来源。公共目录以 `src/data/sites.json` 为唯一数据源，经 Sveltia CMS 写入 Git。
- 保持既有外观、业务规则、稳定 ID、存储键与存档格式。
- 原「市集存档」「异界天赋」「开荒指南」已独立拆分为单独项目（采用方案 A 同域名 Cloudflare Worker Routes 隔离路由）；本站不承载 `/market/*`、`/atlas/*` 与攻略页面，服务端接口只有 `/api/cms/*`。
- 不直接改 `dist` 或 `public/admin/vendor`；改源文件后重建。
- 密钥仅放 Cloudflare Secrets 或未跟踪的 `.dev.vars`，备份放未跟踪的 `.local`；不得提交密钥、本地库、备份或临时预览。
- 不删除或放宽测试以消除失败；补充实际行为回归用例。
- 开发跑最小相关检查，整合由单一负责人统一执行；同一 SHA 共享结果，仅新改动、失败或证据缺口触发相关重跑。纯文档只验格式、引用及约定一致性。
- 自动浏览器验收只用脚本生成的本地环境，禁止指向正式站或线上数据。
- 当前为单正式环境，不创建云端 `preview` 环境。仅本地预览不得推送／部署；按授权推送功能分支并通过 PR 评审，上传 GitHub 不等于获准合并 `main` 或正式发布。遵循 Development 与 Deployment 的实际流程。
- 公开仓库只保存产品交付内容及必要的构建、使用、测试说明；个人开发过程、提示词、内部交接、Skill 与私有证据存放独立私有仓库，不复制私有仓库历史到公开仓库。
