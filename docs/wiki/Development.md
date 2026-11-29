# 开发操作

工程约束与按需阅读入口见 [AGENTS.md](https://github.com/Xinfei-Li/poe2-page/blob/main/AGENTS.md)；本页只列操作细节，按当前阶段查阅。

## 开发与检索

先查相关代码和兼容契约，复用已有校验及组件，不把整页状态、数据、样式与服务端操作堆进一个组件。动态位置或进度可用脚本计算，静态外观放 CSS。格式用 Prettier，换行用 LF。

默认检索示例（历史任务才去掉对应排除项）：

```sh
rg -n '关键词' -g '!docs/navigation-research-*.md' -g '!docs/wiki/Preview-review.md'
```

完成本地预览；界面改动检查桌面与手机。开发期间只跑目标单测、相关类型检查等；模块边界变更跑 `npm run check:architecture`。

## 整合验证

由整合负责人对最终代码执行一次，其他代理复用其 SHA 与证据：

| 范围                  | 检查                                                        |
| --------------------- | ----------------------------------------------------------- |
| 纯文档                | 改动文件 Prettier、引用及约定一致性、`git diff --check`     |
| 通常代码              | `npm run check`（格式、架构、类型、单测、构建）             |
| 交互或存档            | `npm run check:all`（已含 check，另有浏览器验收）           |
| Worker 路由或部署配置 | 另跑 `npm run deploy:check`、`npm run deploy:preview:check` |

长日志通过 rtk/context-mode 摘要，保留退出码、失败用例、关键错误和完整日志定位；不粘贴成功日志。

## 提交、交接与发布

从最新 `main` 建功能分支，先完成本地预览、检查和实际 diff／暂存区审查，只提交本次相关源码与文档。创建清楚的 commit 后按授权推送功能分支；经 PR 进入 `preview`，预览部署和只读验收通过后，再经 PR 进入 `main`，不直接推送自动部署分支。

提交说明问题、最终行为与验证结果；交接和 PR 补必要路径、SHA、检查结果／未完成项、兼容或迁移风险及适用截图，无界面变化不要求截图。用户要求记录设计选择时，再写候选方案、反馈和最终决定；常驻依据放 [设计决定](https://github.com/Xinfei-Li/poe2-page/wiki/Design-decisions)。不复制整份文档。

发布时按 [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment) 对应小节操作：

- 先预览后正式；预览使用 `--env preview`，不修改默认生产绑定。
- 每次等待当前提交的 GitHub 检查与 Cloudflare 部署结果；正式发布后跑只读 smoke，保留可追溯 SHA 与回退路径。
- 数据库迁移前先备份，再迁移对应环境。

`commit` 仅存本地，`push` 上传 GitHub，合入自动部署分支会触发发布；授权边界见 AGENTS。

## 文档维护

README 仅留简介、主要入口、最短上手与导航；使用及运维正文放 `docs/wiki`，代码契约放 `docs`。文档与代码同 PR 审查，链接指向唯一正文，不维护重复副本。

Wiki 只发布已合并内容；经授权可发布已合入 `preview` 的文档，但必须标注预览状态、正式站尚未更新。
