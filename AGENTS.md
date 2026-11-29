# 开发约定

## 架构与兼容红线

- 从仓库根目录运行命令；唯一生产 Worker 配置是根目录 `wrangler.json`。
- 页面只负责界面组合；复用界面放 `components`，状态及请求放 `hooks`，纯逻辑放 `lib`，固定数据放 `data`，样式放 `styles`。
- 首页业务按 `src/features` 拆分；路由放 `src/app`，共享基础控件放 `packages/ui`。遵循 `docs/architecture.md` 依赖方向并保持 `npm run check:architecture` 通过，禁止共享 UI 反向引用业务。
- 后端鉴权、路由处理、登录视图分别维护，所有公共写入必须在服务端校验身份与来源。
- 优先保持现有行为，不顺带修改视觉风格、业务规则或存档格式。
- 攻略的网址、`storageKey`、`data-step` 编号是兼容契约；改结构前按需阅读 `docs/guide-architecture.md`。
- 不直接修改 `dist`、生成的 `archive-store.js` 或 `guide-config.js`；修改源文件并重新构建。
- 密钥只放 Cloudflare Secrets 或未跟踪的 `.dev.vars`，备份放未跟踪的 `.local`。
- 不通过删除或放宽已有测试解决失败；补充与实际行为相关的回归用例。

## 省 Token 与按需工作流

- **按需读文档**：本文件为唯一必读入口；其余 `docs/` 仅在修改对应模块时按小节查阅，禁止为小改动通读 `docs/navigation-home.md`、`docs/wiki/Deployment.md` 或历史交接副本 `.local/orca/HANDOFF.txt`。
- **跳过历史噪音目录**：日常检索默认排除 `docs/legacy/`、`docs/reviews/`、`docs/navigation-research-*.md` 与 `docs/wiki/Preview-review.md`。
- **分级检查与压缩输出**：开发迭代期只跑与改动直接相关的最小检查（如 `typecheck`、`check:architecture` 或目标单测）；整合/提交 PR 前再统一执行一次完整 `npm run check`（涉及交互或存档跑 `npm run check:all`，涉及 Worker/部署跑 `npm run deploy:check`），禁止多代理重复跑全量验收。长日志优先经 `rtk` / `context-mode` 或尾部截断输出。
- **自动浏览器验收边界**：仅使用脚本生成的本地环境，禁止指向正式站或线上数据库。

## 分支、发布与文档

- 从最新 `main` 建功能分支；完成本地预览、检查与 diff 审查后提交（只含相关源码和文档，不上传密钥/本地库/备份/临时预览），经 PR 合入 `preview` 验收后再经 PR 合入 `main`。预览部署使用 `--env preview`，不改默认生产绑定。
- 每次发布等待当前提交的 GitHub 检查与 Cloudflare 部署结果，先预览后正式；正式发布后跑只读 smoke，涉及迁移时先备份并迁移对应环境。仅要求本地预览时不推送/部署；要求云端预览时停在 `preview`，不自动合入 `main`。
- 提交与 PR 描述保持精简，写清改动文件、最终行为、验证结果与必要截图（用户要求记录设计取舍时再补充候选方案）。
- README 仅留简介、入口、最短上手与文档导航；运维说明维护在 `docs/wiki`，代码契约留 `docs`。文档随代码同 PR 审查，Wiki 只发布已合并内容（经授权发布 `preview` 文档须标注预览状态）。
