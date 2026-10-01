# 开发约定

- 从仓库根目录运行命令；唯一生产 Worker 配置是根目录 wrangler.json。
- 页面只负责界面组合；复用界面放 components，状态及请求放 hooks，纯逻辑放 lib，固定数据放 data，样式放 styles。
- 后端鉴权、路由处理、登录视图分别维护，所有公共写入继续在服务端检查身份和来源。
- 优先保持现有行为，不顺带修改视觉风格、业务规则或存档格式。
- 攻略的网址、storageKey、data-step 编号是兼容契约。修改结构前先阅读 docs/guide-architecture.md。
- 不直接修改 dist、生成的 archive-store.js 或 guide-config.js；修改其源文件并重新构建。
- 密钥只放 Cloudflare Secrets 或未跟踪的 .dev.vars，备份放未跟踪的 .local。
- 修改后运行 npm run check；涉及 Worker 路由和部署配置还运行 npm run deploy:check。
- 涉及页面交互或存档行为时运行 npm run check:all；自动浏览器验收仅使用脚本生成的本地环境，禁止指向正式站或线上数据库。
- 日常改动先推 preview 分支并验收，再合并 main；预览部署使用 --env preview，不修改默认生产绑定。
- 不通过删除或放宽已有测试解决失败；补充与实际行为相关的回归用例。
