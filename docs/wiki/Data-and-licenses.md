# 数据、隐私与来源许可

## 数据保存在哪里

| 数据                                           | 保存位置                           | 边界                                       |
| ---------------------------------------------- | ---------------------------------- | ------------------------------------------ |
| 卡片尺寸、最爱 ID、个人网站                    | 当前浏览器 localStorage            | 不跨浏览器或设备自动同步                   |
| 剧情进度、市集与天赋本地档案                   | 各自的浏览器存储                   | 与导航偏好分开，同域名结构改造需保持键兼容 |
| 公共市集与天赋、目录覆盖、推荐、留言、聚合统计 | 对应环境 D1                        | 正式与预览隔离                             |
| 管理密码                                       | Cloudflare Secret 或忽略的本地配置 | 不进入前端、源码或 Wiki                    |
| 备份                                           | 操作者保管的 JSON 或 SQL 文件      | `.local` 不提交 Git                        |

GitHub、D1 和站长导出的公共目录都不会自动备份访客的浏览器存档。清除站点数据会清除个人设置；不同域名的浏览器存档不自动互通。攻略的导入/导出格式及历史兼容限制见 [攻略契约](https://github.com/Xinfei-Li/poe2-page/blob/main/docs/guide-architecture.md)。

2026-10-07 导航改进版本提供「导航备份」入口，用户可主动导出 JSON 并在支持该功能的页面导入。文件包含个人网站、分类、收藏编号和卡片大小，合并保留当前资料及尺寸，不会自动向站长投稿。它不包含攻略、市集、天赋存档，也不代替这些模块各自的备份。详见 [网站使用](https://github.com/Xinfei-Li/poe2-page/wiki/Navigation) 与 [评审及发布记录](https://github.com/Xinfei-Li/poe2-page/wiki/Preview-review)。

当前浏览器另保存最后成功的公开目录缓存，最多使用不足 24 小时。它与个人导航存档分开；成功网络响应会完整替换缓存，过期或损坏时清除并尝试重新读取，不能当作公共目录的永久备份。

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

本项目为非官方玩家工具站，与 Grinding Gear Games 无隶属或背书关系。
