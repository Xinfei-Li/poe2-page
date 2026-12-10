# 数据、隐私与来源许可

## 共享基础组件

2026-11-23 预览架构中的 `packages/ui` 从项目已有的 shadcn/Radix 基础组件抽取，补充表单和弹窗封装。shadcn 的 MIT 版权与许可保留在 `packages/ui/LICENSE`，改编范围记录在 `packages/ui/NOTICE`。Radix 通过包依赖使用，依赖锁文件保留版本；共享组件许可不改变本站其他内容或第三方素材的权利归属。

## 数据保存在哪里

| 数据                                 | 保存位置                           | 边界                                       |
| ------------------------------------ | ---------------------------------- | ------------------------------------------ |
| 卡片尺寸、最爱 ID、个人网站          | 当前浏览器 localStorage            | 不跨浏览器或设备自动同步                   |
| 剧情进度、市集与天赋本地档案         | 各自的浏览器存储                   | 与导航偏好分开，同域名结构改造需保持键兼容 |
| 公共导航目录、分类与推荐标注         | GitHub 仓库中的目录数据            | 后台保存后经构建部署生效                   |
| 公共市集与天赋、推荐、留言、聚合统计 | 对应服务的 D1                      | 与公共导航目录分开                         |
| 管理密码                             | Cloudflare Secret 或忽略的本地配置 | 不进入前端、源码或 Wiki                    |
| 备份                                 | 操作者保管的 JSON 或 SQL 文件      | `.local` 不提交 Git                        |

GitHub、D1 和站长导出的公共目录都不会自动备份访客的浏览器存档。清除站点数据会清除个人设置；不同域名的浏览器存档不自动互通。攻略的导入/导出格式及历史兼容限制见 [攻略契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/guide-architecture.md)。

2026-10-07 导航改进版本提供「导航备份」入口，用户可主动导出 JSON 并在支持该功能的页面导入。文件包含个人网站、分类、收藏编号和卡片大小，合并保留当前资料及尺寸，不会自动向站长投稿。它不包含攻略、市集、天赋存档，也不代替这些模块各自的备份。详见 [网站使用](https://github.com/Xinfei-Li/poe2-page/wiki/Navigation) 与 [评审及发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)。

## 公共目录与隐藏候选

公共导航以仓库中的[网站条目](https://github.com/Xinfei-Li/poe2-page/blob/main/src/data/sites.json)和[分类及推荐配置](https://github.com/Xinfei-Li/poe2-page/blob/main/src/data/navigation.json)为数据源。站长通过 Sveltia CMS 保存到 GitHub，构建部署后随首页提供公开条目；当前目录不再使用 D1 覆盖记录或浏览器的 24 小时目录缓存。

隐藏候选保留在完整目录中供后台核实和编辑，不进入首页公开卡片、搜索或用途筛选，也不占每组默认六项的名额。隐藏仅控制导航展示：仓库是公开的，目录数据中不得填写私密信息。公开候选前应核对网址、用途、说明及评分依据；后台默认「只看隐藏」，可切换为公开或全部，具体保存及排序行为见[站长管理](https://github.com/Xinfei-Li/poe2-page/wiki/Administration)。

## 投稿、留言与站内统计

个人新增网站时，仅将名称、网址、简介和语言交给站长；个人收藏列表不会上传，也不会直接成为公共目录。留言先待审核，明确公开后才对访客可见，站长回复也遵循同一公开状态。

自建导航统计汇总首页访问和公共卡片点击，按 UTC 日期统计，不是独立访客数。不上传个人网站点击、收藏列表或收藏动作；D1 不保存逐次访问日志和原始 IP。限流使用短期轮换的加盐 IP 哈希。

这段说明描述本站自建导航 API 的数据范围，不代替其他第三方资源的隐私政策；不能据此推断页面上所有外部资源的行为。技术字段、限流和存储键见 [导航数据契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-home.md)。

## 账号与权限

公共档案读取无需登录，公共管理写入由服务端验证会话与请求来源。登录 Cookie 使用 HttpOnly、Secure、SameSite=Strict，作用路径为 `/`，会话有效期 8 小时。后台入口隐藏不替代鉴权。

迁移 Worker 时需要重新设置 Secret，平台不提供旧 Secret 明文读取。密钥不放入仓库，也不写入截图、README 或 Wiki。备份与回退见 [发布流程](https://github.com/Xinfei-Li/poe2-page/wiki/Deployment)。

## 来源与许可

剧情攻略基于 [domistae/poe2-leveling](https://github.com/domistae/poe2-leveling)，保留 `Copyright (c) 2026 domistae` 和 [MIT License](https://github.com/Xinfei-Li/poe2-page/blob/main/LICENSE)。这是攻略来源，不是对整个网站设计作者的署名。

第三方样式许可保留在 [apps/market/vendor](https://github.com/Xinfei-Li/poe2-page/tree/main/apps/market/vendor)。图片、字体、游戏术语和第三方素材的权利归各自权利人，不能从代码许可推断素材授权。

外部卡片仅在有依据时标注个人作者。PoE2 折扣站按用户确认标“个人站”，不推测作者姓名。分类、语言与站点版本依据见 [网站核对记录](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-research-20261006.md)。

2026-10-10 新增五份攻略文档和 Sulo 神庙规划，来源与核实限制见 [本轮资源核对记录](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-research-20261007.md)。本站仅链接原入口，不抓取或重新发布攻略全文；外站文档、表格、图片及其他内容的权利与许可仍归相应权利人，不能从本项目许可推断外站授权。社区文档的作者或维护者标注不表示全部内容均由该人独立创作。

惡魔貓表格的精确地址及作者关系由本人公开视频说明核实，表格正文尚未读取。腾讯文档、Google 表格和语雀内容的匿名访问范围、更新日期与适用补丁可能变化；核实过来源不等于已经验证全部内容或当前游戏版本。语言也不作为区服归属的推断依据。

同轮追加的 [PoE2 Lens 工具箱](https://poe2lens.com/) 标注作者「棱镜poe2lens」，依据包括官网与[作者本人发布说明](https://www.caimogu.cc/post/2283062.html)，详见 [PoE2 Lens 核对记录](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/navigation-research-poe2lens-20261010.md)。只收录网页端物价、收益与过滤器入口，不单列或推荐扩展、桌面工具下载；区服保留待核实，不把插件两服支持扩展为整站行情兼容声明。

本轮页脚新增可展开的「收录说明」：常用网站和由此加入最爱的条目由独立第三方提供，与本站无隶属或合作关系；本站仅提供链接导航，不保证第三方内容或服务安全。原则上不推荐需要下载并运行可执行程序的第三方资源。既有 POB2 与 Exiled Exchange 2 本轮保留并明确安装要求，不因新增收录原则批量移除既有条目；保留不表示本站担保其安全。

上述调整已获用户正式发布授权；不新增数据库迁移，不修改后台目录覆盖记录或存储结构。实际检查与部署结果见 [正式发布 PR](https://github.com/Xinfei-Li/poe2-page/pulls?q=is%3Apr+base%3Amain+head%3Apreview)，状态与验收边界见 [评审及发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)。

本项目为非官方玩家工具站，与 Grinding Gear Games 无隶属或背书关系。
