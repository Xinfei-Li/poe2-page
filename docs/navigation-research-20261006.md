# PoE2 导航分类与网站核对

核对日期：2026-10-06。范围是网站公开页面、作者仓库与站点公开数据，未登录外站、下载执行程序或进行交易。部分站点限制自动读取；这些条目注明使用主站搜索索引核对，不能视为完整浏览器功能验收。

## 分类约定

区服、用途和网页语言分别存储。简体中文站不等于国服站；英文工具也不必绑定国际服。每站可有多个用途，主要用途排第一，通用 `tools` 排最后。

| 字段          | 取值                                 | 判定方式                                                                                                                                                                                                |
| ------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serverScope` | `global` 国际服                      | 直接面向 GGG 账号、国际服交易或国际服经济数据                                                                                                                                                           |
| `serverScope` | `china` 国服                         | 明确面向腾讯国服或其资料、行情                                                                                                                                                                          |
| `serverScope` | `universal` 通用                     | 不依赖交易区服，版本差异请参考站点                                                                                                                                                                      |
| `serverScope` | `unknown` 待核实                     | 来源没有足够区服证据；旧存档缺少字段时也归此类                                                                                                                                                          |
| `topics`      | 1–6 个不重复用途                     | `campaign` 剧情攻略、`builds` BD 配装、`database` 资料查询、`economy` 交易物价、`filters` 物品过滤、`hideout` 藏身处、`community` 论坛社区、`official` 官方资讯、`tools` 实用工具、`cosmetics` 外观折扣 |
| `language`    | `zh-Hans` / `zh-Hant` / `en` / `all` | 以链接入口实际语言为准；只有确认简、繁、英三种入口才标全                                                                                                                                                |

`universal` 表示用途不绑定交易服务器，不保证国服与国际服数据版本完全相同。`cosmetics` 在当前界面表示外观折扣，不用于所有含付费装饰的藏身处作品。站长仍可根据后续证据修改分类。

## 原有 15 个常用站

下表的字段顺序与数据文件一致；用途使用实际存储键。

| ID / 网站                       | 区服        | 用途                                    | 语言 | 主站证据与限制                                                                                                                                                                                                                |
| ------------------------------- | ----------- | --------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bahamut-poe2` 巴哈姆特 · PoE2  | `universal` | `community, builds, campaign`           | 繁   | [PoE2 专板](https://forum.gamer.com.tw/B.php?bsn=82273)；[专板公开讨论](https://forum.gamer.com.tw/C.php?bsn=82273&snA=474)同时涉及台服与国际服。主列表自动读取受限，以该站索引与专板帖子交叉核对；不把繁体语言当作国服证据。 |
| `usagi-deals` PoE2 折扣商品     | `global`    | `cosmetics`                             | 简   | [首页](https://poe.usaginest.com/)展示 PoE2 可用折扣；其公开加载的[商品数据](https://poe.usaginest.com/poe2_special.json)指向 GGG 的 `pathofexile.com` / `pathofexile2.com` 商店。按用户确认标注“个人站”，不推断作者姓名。    |
| `cnpoe` 流放工坊                | `universal` | `database, builds, tools`               | 简   | [PoE2 入口](https://cnpoe.com/poe2)及[正则工坊](https://cnpoe.com/poe2/regex)提供正则、技能与基底资料、词缀、装备翻译等。部分外链通往国服交易，不能据此断言整个站点的所有行情兼容两服。                                       |
| `poe2-codex` 流放 Codex         | `universal` | `campaign, database, tools`             | En   | [作者原站](https://domistae.github.io/poe2-leveling/index.html)有剧情、终局、做装指南；入口为英语。不同章节更新进度不一致，使用时核对页面所注补丁。                                                                           |
| `caimogu-poe2` 踩蘑菇 · 国际服  | `global`    | `community, database, builds, campaign` | 简   | [站点](https://poe2.caimogu.cc/)明确为国际服资料入口，含资料、流派与社区。                                                                                                                                                    |
| `caimogu-poe2-cn` 踩蘑菇 · 国服 | `china`     | `community, database, builds, campaign` | 简   | [国服站点](https://poe2cn.caimogu.cc/)单独设置国服内容及腾讯国服注册入口。使用站名“踩蘑菇”。                                                                                                                                  |
| `baicai-workshop` 白菜工坊      | `unknown`   | `filters, database, economy, tools`     | 简   | [首页](https://www.poe2ggg.com/)有做装、过滤器和[物价模块](https://www.poe2ggg.com/modules/price/price.html)。可确认功能，未确认物价来源区服，先标待核实；不因界面简体就标国服。                                              |
| `poe2-official` PoE2 官网       | `global`    | `official`                              | En   | [GGG 英文官网](https://pathofexile2.com/en)，属于国际服运营方信息入口，与腾讯国服官网区分。                                                                                                                                   |
| `poe2-trade` 官方交易           | `global`    | `economy, official`                     | En   | [GGG PoE2 交易](https://www.pathofexile.com/trade2)，部分访问受登录或防机器人限制；不使用 PoE1 `trade` 路径。                                                                                                                 |
| `poe2db` PoE2DB 编年史          | `universal` | `database, builds`                      | 全   | 已分别确认[简体](https://poe2db.tw/cn/)、[繁体](https://poe2db.tw/tw/)和[英语](https://poe2db.tw/us/)入口。查询物品、技能、词缀；数据版本仍需留意。                                                                           |
| `poe-ninja` poe.ninja           | `global`    | `builds, economy, database`             | En   | [PoE2 流派](https://poe.ninja/poe2/builds)与[经济](https://poe.ninja/poe2/economy)入口；[作者 API 文档](https://poe.ninja/docs/api)说明 GGG 通货交易数据来源。导航主链接仍保留流派页面。                                      |
| `mobalytics` Mobalytics         | `universal` | `builds, campaign, database, tools`     | En   | [PoE2 专区](https://mobalytics.gg/poe-2)包含流派、技能、开荒与规划工具。内容按其注明补丁使用，不代表已验证国服当前赛季。                                                                                                      |
| `filterblade` FilterBlade       | `global`    | `filters, tools`                        | En   | [明确选择 PoE2 的入口](https://www.filterblade.xyz/?game=Poe2)，提供过滤器编辑、导出及 GGG 账号同步。尚无国服同步兼容证据。                                                                                                   |
| `craft-of-exile` Craft of Exile | `universal` | `database, tools`                       | En   | [原 PoE2 入口](https://www.craftofexile.com/?game=poe2)推荐使用[新版测试入口](https://beta.craftofexile.com/?game=poe2)。卡片改指新版，保留 ID，标注测试版和版本核对；用途为做装、词缀与概率。                                |
| `pob2` Path of Building 2       | `universal` | `builds, tools`                         | En   | [作者社区仓库](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2)明确是 PoE2 离线配装计算器。语言标记描述仓库入口，不推断软件全语言支持。                                                                        |

## 本站工具及去重

| ID                       | 区服        | 用途              | 处理                                                                                                                                           |
| ------------------------ | ----------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `tool-trade` 市集存档    | `global`    | `economy, tools`  | 保留。本地 `apps/market/src/data/initial-archive.ts` 使用 GGG `pathofexile.com/trade2/search/poe2/` 交易入口。                                 |
| `tool-atlas` 异界天赋    | `universal` | `builds, tools`   | 保留。方案规划与分享不依赖交易服务器。                                                                                                         |
| `tool-leveling` 开荒指南 | `universal` | `campaign, tools` | 保留。它是本地攻略快照，不能把原作者站的新版本直接当成本地内容版本。                                                                           |
| `tool-regex` 正则工坊    | `universal` | `tools`           | 从默认种子移除，常用站已有 `cnpoe`，避免把同一作者站的一个功能重复当作本站工具。旧服务端记录的迁移另由目录维护逻辑处理，不能只靠修改种子删除。 |

## 新增 8 个站点

包含用户指定的藏身处与国服通货站，另加百科、桌面查价、在线天赋、技能数据库、国服过滤器、国服官方入口；没有再堆叠相同类型的 BD 聚合站。

| ID / 名称                                     | 精确入口                                                                                                                    | 区服 / 语言      | 用途                      | 简介与核对结果                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hideoutshowcase-poe2` HideoutShowcase · PoE2 | [PoE2 筛选列表](https://hideoutshowcase.com/hideouts/search?game_version=2&has_mtx=2&hideout_type=0&page=1&search_period=0) | `universal` / En | `hideout`                 | 浏览 PoE2 藏身处布局。主站索引明确显示游戏版本 Path of Exile 2、作品及 MTX 筛选；[作品页](https://hideoutshowcase.com/hideout/show/8872/title/Plateau%20of%20the%20Exile)同样注明 PoE2。用户给的 `www` 泛列表未能正常读取，因此改为主站已有 PoE2 筛选 URL；当前自动读取仍受限，未实际导入布局。基础藏身处、装饰拥有情况和游戏版本会影响使用。 |
| `poecurrency-cn` 国服通货监控                 | [国服通货数据库](https://poecurrency.top/)                                                                                  | `china` / 简     | `economy, tools`          | 国服通货行情与走势。首页可切换 POE1 / POE2；未确认可分享的 POE2 专用路径，卡片说明进入后选择 POE2，不编造查询参数。公开说明为每小时记录，OCR 可能产生偏差，不能描述为官方实时交易接口。                                                                                                                                                       |
| `poe2-wiki` PoE2 Wiki                         | [PoE2 Wiki 首页](https://www.poe2wiki.net/wiki/Path_of_Exile_2_Wiki)                                                        | `universal` / En | `database, campaign`      | 机制、任务与物品百科。社区维护的专门 PoE2 百科，另有[剧情速查](https://www.poe2wiki.net/wiki/Guide%3AActs_quick_guide)。直接抓取受限，主站索引可确认内容；不要标成官方撰写攻略。                                                                                                                                                              |
| `exiled-exchange-2` Exiled Exchange 2         | [作者下载页](https://kvan7.github.io/Exiled-Exchange-2/download)                                                            | `global` / En    | `economy, tools`          | 游戏内物品查价工具。[作者仓库](https://github.com/Kvan7/Exiled-Exchange-2)明确为 PoE2 查价项目；[FAQ](https://kvan7.github.io/Exiled-Exchange-2/faq)指向作者自身发布渠道，故直接链接作者下载页。需安装桌面程序，本次未下载或执行；国服兼容未确认。入口为英语，不把可识别的游戏语言当作网页全语言支持。                                        |
| `poe2-skill-tree` PoE2 天赋规划               | [PoE2 Tools 天赋页](https://www.poe2.dev/skill-tree)                                                                        | `universal` / En | `builds, tools`           | 在线规划角色天赋与升华。页面有节点搜索与升华，明确标 BETA，数据应与实际游戏版本核对。与本站异界天赋用途不同：该站规划角色天赋。                                                                                                                                                                                                               |
| `poe2-skills` POE2 Skills                     | [技能数据库](https://poe2skills.com/skill)                                                                                  | `universal` / En | `database, builds, tools` | 技能数值与辅助兼容查询。[主站更新说明](https://poe2skills.com/news)介绍新的游戏数据、各等级数值与辅助兼容功能，当前技能页可见对应资料。采用现有数据库功能描述，不沿用旧版“技能搭配规划器”说法；不同补丁的数据需核对。                                                                                                                         |
| `yile-filter` 一乐过滤                        | [一乐过滤首页](https://filtereditor.cn/)                                                                                    | `china` / 简     | `filters, tools`          | 国服 PoE2 过滤器编辑。首页明确国服，分别列出 PoE1 / PoE2 版本及通货、宝石规则；卡片提醒选择 PoE2。未找到可靠固定 PoE2 深链接，使用正常首页；未采用读取为 404 的旧下载页。部分站点功能仅注明 PoE1，未归到 PoE2 描述中。                                                                                                                        |
| `poe2-cn-official` PoE2 国服官网              | [腾讯国服官网](https://poe2.qq.com/main.shtml)                                                                              | `china` / 简     | `official`                | 国服公告、活动与下载。从[腾讯域名首页](https://poe2.qq.com/)进入主站，实际 HTTP 200；标题为“流放之路：降临-POE2-官方网站-腾讯游戏”，有新闻及客户端下载入口。使用主站页面而非预约宣传入口。                                                                                                                                                    |

## 其他核对与数据结果

- 用户给的 [B 站个人空间](https://space.bilibili.com/143541859)通过公开 HTTP 访问返回 200，页面标题为“墨客Mok3的个人空间-墨客Mok3个人主页-哔哩哔哩视频”。只核对可访问性，没有检索个人信息或历史内容；不占上述 8 个网站名额。
- PoE2DB 是本轮有明确简、繁、英入口证据的 `all` 条目。一乐过滤有中文切换，不代表已支持英文；Exiled Exchange 的游戏语言支持也不等同网页语言。
- 同名工具采用可核对的作者主站或仓库入口，不依据第三方下载站的名称判定归属；本轮没有加入代练、售金或 RMT 入口。
- 最终默认目录共 **26 条：23 个常用网站、3 个本站工具**。保留全部继续使用的稳定 ID；新增 8 条、退休重复 `tool-regex` 一条。站长已经保存的自定义内容与旧目录记录，需要由服务端兼容逻辑保留和迁移，本文不授权覆盖。
- 暂不添加 `poe2.re`、其他读取失败的在线规划器或重复 BD 聚合站；当前证据不足或现有工具已覆盖其用途，可以以后再核实。
