# 开发约定

- 从仓库根目录运行命令；唯一生产 Worker 配置是根目录 wrangler.json。
- 页面只负责界面组合；复用界面放 components，状态及请求放 hooks，纯逻辑放 lib，固定数据放 data，样式放 styles。
- 首页业务按 src/features 拆分；路由放 src/app，共享基础控件放 packages/ui。遵循 docs/architecture.md 的依赖方向；npm run check:architecture 纳入检查，不允许共享 UI 反向引用应用业务。
- 后端鉴权、路由处理、登录视图分别维护，所有公共写入继续在服务端检查身份和来源。
- 优先保持现有行为，不顺带修改视觉风格、业务规则或存档格式。
- 攻略的网址、storageKey、data-step 编号是兼容契约。修改结构前先阅读 docs/guide-architecture.md。
- 不直接修改 dist、生成的 archive-store.js 或 guide-config.js；修改其源文件并重新构建。
- 密钥只放 Cloudflare Secrets 或未跟踪的 .dev.vars，备份放未跟踪的 .local。
- 修改后运行 npm run check；涉及 Worker 路由和部署配置还运行 npm run deploy:check。
- 涉及页面交互或存档行为时运行 npm run check:all；自动浏览器验收仅使用脚本生成的本地环境，禁止指向正式站或线上数据库。
- 日常修改从最新 main 创建功能分支；先完成本地预览、检查与差异审查，再创建清楚的 commit 并推送功能分支。通过 PR 进入 preview，预览部署和只读验收通过后，再通过 PR 合并 main。预览部署使用 --env preview，不修改默认生产绑定。
- 推送前检查实际 diff 与暂存区，只提交本次相关源码和文档，不上传密钥、本地数据库、备份或临时预览。提交信息和 PR 描述说明问题、最终行为、验证结果；用户明确要求记录设计选择时，补充候选方案、反馈和最终决定。
- 每次发布等待当前提交的 GitHub 检查与 Cloudflare 部署结果，先预览后正式；正式发布后运行只读 smoke，保留可追溯提交和回退路径。涉及数据库迁移时先备份并迁移对应环境。用户要求仅本地预览时不得推送或部署；明确要求上传 GitHub 并提供云端预览时，可按流程推送并部署 preview，停在预览评审，不据此合并 main 或发布正式站。
- README 仅保留项目简介、主要入口、最短上手和文档导航；详细使用与运维说明维护在 docs/wiki 并发布到 GitHub Wiki，代码契约保留在 docs。文档与代码同一 PR 审查，Wiki 只发布已合并内容，避免手工维护两套正文。经用户授权，可发布已合并到 preview 的文档，但须明确标注预览状态及正式站尚未更新。
- 不通过删除或放宽已有测试解决失败；补充与实际行为相关的回归用例。
