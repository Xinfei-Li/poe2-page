# 开发规范

具体约定以主仓库 [AGENTS.md](https://github.com/Xinfei-Li/poe2-page/blob/main/AGENTS.md) 为准。目标是能单独修改页面、组件、样式或数据，同时保留已有网址和用户存档。

## 职责分开

2026-11-23 的预览重构将首页业务放入 `src/features`，路由放入 `src/app`，基础控件放入工作区包 `packages/ui`。每个 feature 继续遵循下面的职责划分；不把业务请求、目录数据或背景样式放进共享 UI 包。精确依赖方向见架构契约。

| 层                  | 负责什么                         |
| ------------------- | -------------------------------- |
| `pages`             | 组合页面、组件及控制器 Hook      |
| `components`        | 可复用界面与范围明确的业务界面   |
| `hooks`             | 加载、保存、状态和浏览器生命周期 |
| `lib`               | 校验、请求、存储和纯逻辑         |
| `data`              | 固定目录、词条、配置和示例数据   |
| `styles`            | 公共、页面或组件样式             |
| `server` / `shared` | 服务端路由、鉴权与前后端共用契约 |

不要把整页状态、完整数据字典、样式和服务端操作堆进一个组件。职责与具体入口见 [架构导览](https://github.com/Xinfei-Li/poe2-page/wiki/Architecture)。新增功能先复用已有校验和组件，不为了统一命名随意修改稳定 ID、存储键或网址。

## 修改与验证

1. 了解相关代码和兼容契约，明确本次范围。剧情结构改动先读 [攻略兼容契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/guide-architecture.md)。
2. 修改源文件，完成本地预览。页面调整同时检查桌面和手机，保留任务未要求改变的外观与行为。
3. 运行 `npm run check`（含格式、架构依赖边界、类型、单测和构建）；涉及页面交互或存档行为时运行 `npm run check:all`；Worker 路由或部署配置变更还需部署干跑。完整发布门槛见 [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)。
4. 查看实际差异和暂存区，排除无关改动、密钥、数据库、临时预览与生成文件。修正失败原因，不删除断言或放宽测试来通过检查。

格式由 Prettier 统一，Git 换行使用 LF。动态位置或进度值可由脚本计算，静态外观放在 CSS 中。后端公共写入继续验证身份和来源，不能因为页面隐藏了入口就省略服务端鉴权。

## 提交与 PR

从最新 `main` 创建功能分支。先通过本地检查，再创建清楚的 commit 并推送该分支；通过 PR 进入 `preview`，预览验收后再通过 PR 进入 `main`。不要把日常开发直接推送到自动部署分支。

提交记录写出具体变化，例如 `style: apply subtle A gradients to website cards`。PR 描述让没有参与对话的人也能理解：

- 原问题与最终行为，必要时给出前后对照。
- 涉及的范围及兼容性、数据库迁移要求。
- 当前提交实际完成的检查及结果，未完成项目明确说明。
- 界面变化的截图或预览证据。
- 用户要求记录的候选方案、反馈和最后选择；常驻设计依据放入 [设计决定](https://github.com/Xinfei-Li/poe2-page/wiki/Design-decisions)。

`commit` 保存本地记录；`push` 上传到 GitHub；合并到自动部署分支会触发对应站点发布。用户仅要求本地预览时，不推送或部署。用户明确要求上传 GitHub 和云端预览时，可推进到 `preview` 并等待评审，不自动合并 `main`。后续完整步骤与回退要求见 [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)。

## 文档与代码一起维护

README 只保留简介、入口、最短上手和文档导航。使用、开发、站长操作和运维说明写在 `docs/wiki`；精确的架构、API 与兼容契约留在 `docs`。先在同一个 PR 审查，再发布已合并的 Wiki 内容；经用户授权发布 `preview` 中的文档时，明确标注预览状态，不描述为正式站行为。文档链接应指向唯一的权威正文，避免复制出两套相同说明。
