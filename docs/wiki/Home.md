# Poe2.page 项目手册

Poe2.page 是流放之路 2（Path of Exile 2）的非官方玩家导航站：默认按六种常规用途分组展示常用第三方网站，访客可在当前浏览器收藏网站、切换卡片尺寸，并按区服、站长推荐、用途、语言和标记筛选；低频条件与排序集中在「更多」面板。

[正式网站](https://poe2.page) · [源码仓库](https://github.com/Xinfei-Li/poe2-page)

## 现行架构一览

- **静态主站**：Astro 7 预渲染首页，客户端只用轻量原生脚本处理筛选、收藏和卡片尺寸，部署在 Cloudflare Workers（`poe2-page`，仅绑定 `poe2.page`）。
- **目录数据**：公共站点、编辑顺序和逐站推荐档位存于 `src/data/sites.json`，目录版本和分类元数据存于 `src/data/navigation.json`。没有数据库。
- **站长后台**：`/admin/` 使用 Sveltia CMS，通过 GitHub OAuth 把修改提交到 `main`；构建部署完成后才在首页生效。
- **首页分组**：常用网站默认按交易与查价、角色构筑、过滤器、做装与工具、攻略资料、资讯社区六种常规主用途分组，每组默认显示前六个公开网站。组内默认按推荐档位（站长推荐 → 首选 → 好用 → 备选）排列。最爱和核心必备各有区块，访客可在「更多」中开启额外的「封号风险」用途。
- **单正式环境**：只有 `main` → `poe2.page` 一个线上环境，不创建云端预览。日常验证在本地完成。

原「市集存档」「异界天赋」「开荒指南」已归档并与 `poe2.page` 解绑，主站对这些旧路径统一返回 404，不再有其他 Worker 接管 `poe2.page` 的任何路径。本站不再提供留言板、私密联系表单或任何访客写入接口。

## 按需查阅

| 你想做什么                     | 从这里开始                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------- |
| 找网站、筛选资源、保存收藏     | [网站使用](https://github.com/Xinfei-Li/poe2-page/wiki/Navigation)           |
| 在本地运行、检查项目           | [开发运行](https://github.com/Xinfei-Li/poe2-page/wiki/Getting-started)      |
| 修改代码、准备提交和 PR        | [开发规范](https://github.com/Xinfei-Li/poe2-page/wiki/Development)          |
| 上线、配置密钥或回退           | [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)           |
| 自动检查桌面和手机交互         | [浏览器验收](https://github.com/Xinfei-Li/poe2-page/wiki/Browser-acceptance) |
| 在后台编辑、排序、公开网站条目 | [站长管理](https://github.com/Xinfei-Li/poe2-page/wiki/Administration)       |
| 找到代码入口                   | [架构导览](https://github.com/Xinfei-Li/poe2-page/wiki/Architecture)         |
| 理解界面与架构选择的依据       | [设计决定](https://github.com/Xinfei-Li/poe2-page/wiki/Design-decisions)     |
| 确认存储边界与来源许可         | [数据与许可](https://github.com/Xinfei-Li/poe2-page/wiki/Data-and-licenses)  |

## 文档维护方式

本 Wiki 的编辑源为主仓库的 [docs/wiki](https://github.com/Xinfei-Li/poe2-page/tree/main/docs/wiki)。修改源文件，通过与代码相同的 PR 审查，合并到 `main` 后再按 [开发规范](https://github.com/Xinfei-Li/poe2-page/wiki/Development) 的「文档维护」小节同步到 Wiki 仓库；不要在 GitHub 网页编辑器中另写一套正文。Wiki 页面之间使用完整页面地址，指向代码的链接使用主仓库地址。

README 保留简介和最短上手；架构与数据契约随代码放在 [docs](https://github.com/Xinfei-Li/poe2-page/tree/main/docs)，本手册只提供必要导览。文档中的流程和验收范围不代表某次发布已通过，实际检查、部署版本和回退点以对应提交、PR、GitHub Actions 与 Cloudflare 部署记录为准。
