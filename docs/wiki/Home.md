# Poe2.page 项目手册

Poe2.page 是流放之路 2 的非官方玩家导航，包含网站收藏、剧情攻略、市集档案、异界天赋和留言板。

[正式网站](https://poe2.page) · [预览网站](https://preview.poe2.page) · [源码仓库](https://github.com/Xinfei-Li/poe2-page)

**2026-11-28 预览调整：三个自建工具从公共导航移除，原网址与存档保留；xinfei.li 改为四按钮入口。** [查看入口预览](https://preview.poe2.page/xinfei/)，使用与域名约定见 [独立入口](https://github.com/Xinfei-Li/poe2-page/wiki/Portal)。正式部署状态以本轮 [预览评审](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review) 及关联 PR 为准。

**2026-11-23 预览改造：React Router 按需加载、首页 feature 分层、共享 shadcn/Radix 控件及后端模块边界。正式站尚未更新。** 设计选择见 [设计决定](https://github.com/Xinfei-Li/poe2-page/wiki/Design-decisions)，本轮验收与部署状态见 [预览评审](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)。

**2026-10-10 发布说明：用户已审查并批准「攻略文档」用途、六个外部资源及页脚调整正式发布，同时追加棱镜poe2lens 的 PoE2 Lens 工具箱。默认目录共 30 个外部网站和 3 个本站工具，B 站名称为「B站:墨客Mok3」。** 实际检查、部署与只读验收结果见 [正式发布 PR](https://github.com/Xinfei-Li/poe2-page/pulls?q=is%3Apr+base%3Amain+head%3Apreview)，范围与历史记录见 [评审及发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)，来源见 [六项资源核对记录](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-research-20261007.md) 与 [PoE2 Lens 核对记录](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-research-poe2lens-20261010.md)。

| 你想做什么                   | 从这里开始                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------- |
| 找网站、筛选资源、保存收藏   | [网站使用](https://github.com/Xinfei-Li/poe2-page/wiki/Navigation)           |
| 在本地运行、检查项目         | [开发运行](https://github.com/Xinfei-Li/poe2-page/wiki/Getting-started)      |
| 修改代码、准备提交和 PR      | [开发规范](https://github.com/Xinfei-Li/poe2-page/wiki/Development)          |
| 预览、上线、备份或回退       | [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)           |
| 自动检查桌面和手机交互       | [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance) |
| 管理卡片、推荐、留言和统计   | [站长管理](https://github.com/Xinfei-Li/poe2-page/wiki/Administration)       |
| 找到代码入口、重构剧情攻略   | [架构导览](https://github.com/Xinfei-Li/poe2-page/wiki/Architecture)         |
| 理解界面选择的依据           | [设计决定](https://github.com/Xinfei-Li/poe2-page/wiki/Design-decisions)     |
| 确认存储边界与来源许可       | [数据与许可](https://github.com/Xinfei-Li/poe2-page/wiki/Data-and-licenses)  |
| 查看全站评估与后续优先级     | [网站整体评估](https://github.com/Xinfei-Li/poe2-page/wiki/Site-review)      |
| 核对导航改进、评审与发布记录 | [云端预览评审](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)   |

## 文档维护方式

本 Wiki 的编辑源为主仓库的 [docs/wiki](https://github.com/Xinfei-Li/poe2-page/tree/main/docs/wiki)。修改源文件，通过与代码相同的检查和 PR 审查，合并后再发布 Wiki；不要在 GitHub 网页编辑器中另写一套正文。Wiki 页面间使用完整页面地址；指向代码的链接使用主仓库地址。

用户授权云端预览时，已经合并到 `preview` 的评审与功能文档也可发布 Wiki，来源为 [预览分支文档](https://github.com/Xinfei-Li/poe2-page/tree/preview/docs/wiki)。这类内容必须明确标注适用预览，不能将其描述为正式站已经上线。本轮架构文档在 `preview` 合并和检查通过后同步；不发布功能分支上的未合并内容。

2026-10-07 导航改进与实心收藏星标的历史评审记录保留在 [评审及发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)。2026-10-10 六项资源、分类及页脚的预览部署与只读验收已通过，见 [PR #7 验收记录](https://github.com/Xinfei-Li/poe2-page/pull/7#issuecomment-6094577959)；该结果不代替追加 PoE2 Lens 后的检查。

README 保留简介和最短上手。架构、API、存档兼容与迁移契约继续随代码放在 [docs](https://github.com/Xinfei-Li/poe2-page/tree/main/docs)，本手册只提供必要导览。历史资料 `docs/legacy` 供查阅来源，不能作为现行部署步骤。

文档中的流程和验收范围不代表某次发布已通过。实际检查、部署版本和回退点以对应提交、PR、GitHub Actions 与 Cloudflare 部署记录为准。
