# 首页导航、站长管理与留言板

首页品牌为 Poe2.page，按「最爱的网站 → 常用网站 → 工具目录」排列。点击星标将网站移到第一层；取消后返回原分类。默认目录有 30 个常用外部网站和 3 个本站工具（市集、天赋、攻略），共 33 条，后台维护后实际数量可以不同。社区正则功能统一从流放工坊进入，不再重复放入本站工具目录。导航下方为审核后公开的留言板。

本文件维护源代码、API、存储及迁移契约。用户操作见 [网站使用](wiki/Navigation.md)，后台操作见 [站长管理](wiki/Administration.md)，发布流程见 [发布流程](wiki/Deployment.md)。

本文件包含 2026-10-10 攻略文档、页脚收录说明与 PoE2 Lens 的发布契约。用户已审查上一轮预览并明确授权正式发布，同时要求新增 PoE2 Lens；实际检查、部署和只读验收结果见 [正式发布 PR](https://github.com/Xinfei-Li/poe2-page/pulls?q=is%3Apr+base%3Amain+head%3Apreview)，当前与历史范围见 [评审及发布记录](wiki/Preview-review.md)。本轮没有新增数据库迁移，不修改后台覆盖记录或存储结构。

## 代码职责

- `apps/home/src/pages/Home.tsx`：页面组合、筛选与弹窗切换，不承担留言表单或后台业务逻辑。
- `src/components/WebsiteCard.tsx`、`AddWebsiteDialog.tsx`、`CardSizeControl.tsx`：复用卡片、新增表单和顶栏尺寸切换；不直接操作数据库。
- `apps/home/data/navigation.ts`：服务端默认公共目录，包含名称、网址、简介、功能要点、语言、区服、用途、已核实个人站作者、插画、分组和顺序；`src/data/navigation.ts` 保留兼容导出。日常公共目录维护通过站长后台完成。
- `shared/navigation-taxonomy.ts`、`src/lib/directory-filters.ts`、`src/hooks/useDirectoryFilters.ts`：共享分类、纯筛选逻辑及当前页面筛选状态；`NavigationFilters.tsx` 和 `TopicIcon.tsx` 负责呈现。
- `src/hooks/useWebsiteCatalog.ts`、`src/lib/website-catalog.ts`：从公开 API 加载目录，处理校验、失败重试和页面重新获得焦点时刷新。
- `src/hooks/useNavigation.ts`：当前浏览器偏好、收藏与新增网站流程。
- `src/lib/navigation-backup.ts`、`src/hooks/useNavigationBackup.ts`、`src/components/NavigationBackupControl.tsx`：个人导航备份协议、文件读取与合并预览状态、导入导出界面；与站长公共目录备份分开。
- `src/lib/website-catalog-cache.ts`：有限期公开目录缓存的校验、读取与写入；不使用个人存档键。
- `src/lib/navigation.ts`、`submissions.ts`：存档解析及请求；`shared/navigation-validation.ts` 为前后端共用的输入校验。
- `src/styles/home.css`：导航与弹窗样式。后台使用独立的 `navigation-admin.css`。
- `src/components/NavigationFooter.tsx`、`src/styles/navigation-footer.css`：页脚 B 站链接和原生 `details` 收录说明；页面只组合组件，样式单独维护。
- `src/pages/NavigationAdmin.tsx`、`components/navigation-admin`：公共目录、用户推荐、访问统计和留言管理的页面组合与管理组件。
- `src/hooks/useCatalogAdmin.ts`、`useNavigationSubmissions.ts`、`useNavigationAnalytics.ts`：分别维护目录写入、推荐管理和统计请求状态。
- `src/lib/catalog-admin-api.ts`、`catalog-backup.ts`、`navigation-analytics.ts`：目录请求、JSON 备份与聚合事件上报。
- `apps/home/server/navigation-api.ts`、`navigation-catalog-api.ts`、`navigation-analytics.ts`：投稿、公共目录与聚合统计 API；管理读取及公共目录写入继续验证现有站长会话。
- `apps/home/shared/navigation-catalog.ts`、`navigation-analytics.ts`：前后端共享的目录与统计契约及输入校验。
- `src/components/guestbook`、`src/hooks/useGuestbook.ts`、`useGuestbookForm.ts`、`useGuestbookAdmin.ts`：留言展示、表单和管理请求；`src/lib/guestbook-api.ts`、`shared/guestbook.ts`、`server/guestbook-api.ts` 分别维护客户端请求、共用校验、服务端审核与限流。留言样式独立放在 `src/styles/guestbook.css`。

顶栏提供带图标的大、中、小卡片按钮，点击即可切换并保存当前浏览器的选择，无需打开设置弹窗。小卡显示名称、图标、语言和操作；中卡增加简介、网址、已核实个人站的作者、区服和一个重要使用提示或主用途；大卡再增加完整功能要点、全部用途分类，内置工具卡保留插画。工具目录在桌面的大、中模式为两列，小模式为四列；手机分别为一列、一列和两列。

首页使用 `/home/world.webp` 作为游戏背景。`.directory-panel` 是包住最爱、常用网站、工具目录三个区块的一整块半透明毛玻璃底板；页头搜索、通知、待提交提示和页脚位于底板之外。顶栏、底板与卡片均保留半透明背景和模糊效果，自动验收检查浏览器实际计算的背景透明度与非零 `backdrop-filter`，防止构建时只留下无效前缀导致模糊失效。

作者仅标注在已有明确信息的个人网站卡片内，使用纯文本 `.website-author`，不增加作者外链。例如流放 Codex 在中、大卡显示 `domistae`，小卡省略。PoE2 折扣站按用户确认标“个人站”，不推测作者姓名。未核实作者的网站不推测归属，也不将某个个人站作者标成整站作者。页脚显示 Poe2.page、非官方玩家导航说明及 [B站:墨客Mok3](https://space.bilibili.com/143541859) 链接；不显示后台入口或攻略署名。B 站链接在新标签页打开，不嵌入视频。攻略来源与 MIT 许可继续保留在攻略页面和许可证文件中，详细说明见 [数据与许可](wiki/Data-and-licenses.md)。

页脚新增默认收起的原生 `details`「收录说明」：常用网站及由此加入最爱的条目由独立第三方提供，与本站无隶属或合作关系；本站仅提供链接导航，不保证第三方内容或服务安全。原则上不推荐需要下载并运行可执行程序的第三方资源。既有 POB2 与 Exiled Exchange 2 本轮保留并明确安装要求，不因新增收录原则批量移除既有条目。

语言标记为繁（繁体中文）、简（简体中文）、En（英文）、全（已确认支持简体、繁体及英文），统一使用 13px 正常字重标签放在卡片右上角，三档尺寸均显示；按实际入口和网站支持情况维护，不凭名称猜测。

## 区服与用途

`serverScope` 与 `topics` 独立于语言和目录层级：

| 字段          | 值与含义                                                                                                                                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `serverScope` | `global` 国际服、`china` 国服、`universal` 通用、`unknown` 待核实                                                                                                                                                             |
| `topics`      | `campaign` 剧情攻略、`documents` 攻略文档、`builds` BD 配装、`database` 资料查询、`economy` 交易物价、`filters` 物品过滤、`hideout` 藏身处、`community` 论坛社区、`official` 官方资讯、`tools` 实用工具、`cosmetics` 外观折扣 |

一个网站可有多个用途，主用途排第一，用于分类图标；无明确区服证据时使用待核实，不能根据中文或英文界面推断。通用表示“不依赖交易区服，版本差异请参考站点”。选择国服或国际服时同时展示通用资源；选择通用仅显示通用资源；待核实网站仍能在全部区服中找到。

`documents` 用于作者或社区整理的在线攻略、表格和知识库，`database` 表示资料查询用途；允许同一条目同时拥有两者，并附加剧情或 BD 等主题。共享分类同时用于公共卡片、个人新增网站、后台编辑、筛选和备份校验，不另设文档目录或存储格式。

文字搜索与区服、用途筛选共同作用于三层导航，不改变收藏、顺序或本地存档。搜索覆盖名称、简介、网址、作者和分类信息；清除筛选恢复完整目录。个人新增网站可选择区服和多个用途，仅本地保存；旧个人存档缺少当前筛选维度时仍保留可见并说明未分类，已知维度与文字搜索照常筛选，不把未知分类推测为已知值。旧公共覆盖记录缺失分类时沿用同 ID 默认条目的分类，站长显式保存的值优先。

2026-10-06 新增藏身处布局、国服通货行情、PoE2 Wiki、桌面查价、在线角色天赋、技能兼容查询、国服过滤器和腾讯国服官网，共 8 条；移除重复 `tool-regex` 种子后，当时默认总数为 26。核实入口、语言和版本限制见 [网站研究记录](navigation-research-20261006.md)。例如通货监控需进入后选择 POE2，天赋规划和制作模拟的测试版数据需核对游戏版本。

2026-10-10 已审查预览增加 `lpy-atlas-encyclopedia`、`demoncat-poe2-portal`、`guigui-poe2-guide`、`sulo-temple-planner`、`yiguoyu-poe2-docs`、`aming-campaign-doc` 六个稳定 ID，当时默认共 32 条。其中五项为攻略文档；Sulo 只标 `tools` 与 `universal`，其余区服为 `unknown`。语言分别为 Sulo 英文、惡魔貓繁体，其余简体。炖了一锅鱼总集保留进入后选择流放之路2的提示；作者、精确网址及读取限制见 [本轮资源核对记录](navigation-research-20261007.md)。惡魔貓正文尚未读取，仅由作者本人视频核实精确链接及作者关系，不声称所有资源均可匿名阅读或适用最新游戏版本。

正式发布范围追加 `poe2lens`，名称为「PoE2 Lens 工具箱」，作者标注「作者 · 棱镜poe2lens」，入口为 <https://poe2lens.com/>。简介为「物价、收益计算与过滤器编辑」，功能要点为「进入后选择 PoE2」「物价与收益参考」「在线过滤器编辑」；语言为 `zh-Hans`，区服为 `unknown`，用途按 `economy`、`tools`、`filters`、`database` 排列。只收录网页入口，不单列或推荐其扩展、桌面工具下载；插件支持国际服和国服的说明不推广为全站行情双服通用。来源与边界见 [PoE2 Lens 核对记录](navigation-research-poe2lens-20261010.md)。

## 动态公共目录

首页通过 `GET /market/api/navigation/catalog` 动态读取当前可显示的公共卡片。接口按目录分组与排序值返回，不包含隐藏或已删除卡片。页面初次加载及重新获得焦点时更新目录；读取失败会显示重试入口，只保留仍有效的最后成功公开快照和独立的个人网站。不回退到内置默认卡片，以免重新展示已被站长隐藏或删除的条目。

公共目录缓存使用独立 localStorage 键 `poe2.page.public-catalog.v1`，结构包含 `version: 1`、`cachedAt` 和 `sites`。时间戳必须为正安全整数、不能晚于当前时间，年龄严格小于 24 小时。缓存校验最多 500 条公开卡片，拒绝隐藏条目、重复 ID、危险协议和含凭据网址；超过 2,000,000 字符、损坏、未来时间或过期的缓存会被忽略并尽力删除该键，不触碰个人导航存档。

有效缓存可以跨刷新恢复，但每次进入或返回页面仍重新请求网络；失败时显示缓存来源时间。成功响应完整替换目录和缓存，包括空列表及隐藏、删除后的结果，不把旧缓存与新列表合并。缓存写入失败时尽力清掉旧公共缓存，存储不可用不阻止正常网络读取。页面保持打开直至缓存到期时，也会清除过期的公开快照并尝试刷新。

服务端以 `apps/home/data/navigation.ts` 为默认数据，按稳定 `id` 合并 D1 的 `navigation_site_overrides`。后台新增和修改写入覆盖记录，隐藏写入 `hidden`，删除写入删除标记（tombstone）。已有覆盖记录和删除标记优先于代码默认数据，因此重新部署不会把后台修改重置，也不会让已删除的默认卡片复活。没有覆盖记录的默认条目仍可随代码更新。

公共目录编辑保留卡片 ID。个人最爱只保存 ID，后台隐藏或删除不会清除浏览器中的这些 ID：条目不可见时不显示对应最爱卡片，同一 ID 重新显示后仍可按原收藏呈现。用户自己新增的网站与公共目录分开，不受后台公共卡片删除影响。避免在默认数据维护中随意重命名 ID。

## 数据边界

作者标注按站点公开信息核对，仅用于相应卡片（2026-10-06）：[流放工坊](https://cnpoe.com/poe2)、[domistae 原作仓库](https://github.com/domistae/poe2-leveling)、[poe.ninja 作者说明](https://poe.ninja/support)、[白菜工坊](https://www.poe2ggg.com/)、[FilterBlade 团队说明](https://www.filterblade.xyz/?game=Poe2)。白菜工坊只确认是个人开发，未填写推测的作者名；未核实作者的站点不加署名。

`poe2.page.navigation.v1` 是新增的 localStorage 键，保存卡片大小、最爱 ID 和个人网站。与剧情进度、市集及天赋存档的键分开。不同浏览器或设备之间不自动同步；同浏览器同域名标签页会同步。清除浏览器站点数据也会清除这些个人设置。

新增网站时表单明确提示：网站信息会提交给站长，个人最爱列表不会上传。个人网站不会自动写入公共导航，也不会影响其他用户。保存失败时不发送投稿；网络提交失败时保留个人网站，首页出现「待提交网站」区域，点击「重试提交」即可重送。全部送达后该区域自动消失，刷新也会保留尚未送达的记录。原始存档损坏时先保留原文；用户后续主动修改前会将原文备份到同名前缀的 `.recovery.<时间>` 键，备份失败则停止写入。

每次提交只包含名称、网址、简介和语言，服务端不抓取用户网址。短期重复网址在数据库中去重，匿名接口统一返回接受结果，不透露其他用户是否提交过该网址。限流使用加盐 IP 哈希，每小时最多 20 次；不保存原始 IP、不上传浏览历史。

## 个人导航备份契约

个人导航备份由 `navigation-backup.ts` 导出 `{ format: "poe2.page.navigation", version: 1, exportedAt, preferences: { size, favorites, websites } }`。`websites` 仅含个人网站 ID、名称、网址、简介、语言及可选区服/用途，不导出公共目录、后台数据或待提交状态；`favorites` 保留公共及个人收藏 ID。该格式不能代替站长目录 JSON 或其他模块存档。

导入限制为 2 × 1024 × 1024 字节、最多 200 个个人网站和 300 个收藏；合并后仍检查同样数量上限。校验格式与版本、ISO 导出时间、允许字段、唯一个人 ID、有效公开绝对网址及个人收藏对应网站。格式不支持、危险网址或缺失个人收藏引用会拒绝，不通过容错截断掩盖丢失。输入中的布尔型 `submissionPending` 仅兼容读取并丢弃，不导出也不恢复到新条目。

界面先显示合并摘要，用户确认时针对最新个人存档重新合并并保存。按规范化网址匹配当前公开目录或已有个人网站，重复条目不覆盖原名称、简介或分类；新条目若 ID 冲突，生成独立个人 ID，并把导入收藏映射到最终 ID。现有收藏和卡片大小不变，新增收藏去重；暂不可用的公共收藏保留编号而不创建网站。新导入个人条目的 `submissionPending` 为 `false`，导入流程不调用站长投稿接口，已有条目的待提交状态不被更改。

选中文件、预览摘要或取消弹窗不写入存档；保存失败保留错误，不显示合并成功。导出文件由用户保管，不提供账号同步，不触碰攻略、市集、天赋或公共目录数据。

## 站长管理

站长直接在地址栏打开 `/admin`；普通访客的首页、市集及天赋页面不显示站长登录或管理入口。旧 `/market/navigation-admin` 和尾斜杠入口以 303 跳转到 `/admin`；匿名访问 `/admin` 再以 303 跳转到 `/market/login?next=/admin`，使用原有站长密码登录后返回后台。后台页面与管理 API 均验证会话身份，隐藏链接不代替鉴权。

会话 Cookie 的路径为 `/`，让后台页面与 `/market/api` 使用同一会话；登录同时清理旧 `/market` 路径 Cookie，退出清理两个路径，避免旧 Cookie 与新会话混用。后台响应不缓存并禁止搜索收录。

「网站卡片」为默认页签，管理当前完整公共目录，包括隐藏卡片。站长可新增、编辑名称、网址、简介、语言、区服、用途、分类、图标短字、作者标注、功能要点、插画、归属目录和显示状态；上移、下移按所属分组的完整顺序处理，搜索和筛选不会把其他卡片从排序请求中遗漏。公共目录最多 500 张卡片，规范化后重复的网址会被拒绝，默认内置工具也可由站长编辑、隐藏或删除。

保存得到服务端成功响应后才显示已保存并关闭编辑器；失败保留输入，供修正或重试。切换处理用户推荐不会覆盖当前编辑稿，须先选择保留当前编辑稿或明确放弃后再添加推荐。删除需在页面再次确认，隐藏和删除都不会修改访客浏览器中的收藏记录。会话失效时提示重新登录。

「用户推荐」保留按待查看、已查看、已忽略或全部筛选，以及分页、标记和删除匿名投稿的功能。点击「加入公共目录」仅打开预填编辑器，站长核实并点击「保存并发布」后才写入公共目录。发布不自动改变推荐的审核状态，避免发布成功与状态写入失败相互混淆。删除推荐记录不会删除用户浏览器中的网站，收件箱内容不提供给未登录访客。

「导出目录备份」下载当前已加载的完整有效目录，包括隐藏卡片、排序、区服、用途、作者、功能要点和插画配置，不受当前搜索或目录筛选影响。JSON 结构为 `{ version: 1, exportedAt: "ISO 时间", sites: [...] }`，建议先刷新目录再导出。只导出目录字段，不含密钥、用户推荐、私人收藏、留言或统计；已删除条目的墓碑不在该快照内。当前不提供导入功能，备份全库或保留删除历史仍应使用 D1 SQL 导出。

## 留言审核与回复

访客可填写最多 30 字的称呼和 1–1000 字留言，称呼留空显示“访客”。表单提示审核后公开；发送失败保留输入，成功只说明已送审，不立即出现在公开列表。留言以纯文本呈现，不执行用户输入的 HTML。公开列表分页并支持刷新。

`POST /market/api/guestbook` 接收留言，严格检查来源、JSON 大小和字段，默认写入 `pending`。服务端按小时轮换加盐 IP 哈希限流，每小时最多 10 次；一小时内同称呼、同内容去重。不保存原始 IP，也不把去重指纹或限流键返回给访客。

`GET /market/api/guestbook` 返回 `{ messages, hasMore }`，只含 `published` 留言及其站长回复，不返回待审核或隐藏记录。`GET /market/api/guestbook/admin` 必须通过站长会话检查，匿名访问返回 403；后台可按待审核、已公开、已隐藏或全部筛选。

站长在「留言管理」中明确点击公开后，访客才能看到相应留言和回复。保存回复不会改变公开状态；清空并保存可以删除回复。隐藏后访客不再看到整条留言及回复，后台仍保留；删除则在页面确认后永久删除留言和回复。写入失败显示错误并保留编辑内容，会话失效提示重新登录。

## 聚合访问统计

「访问统计」展示首页访问次数、公共网站点击次数、每日趋势和点击前 20 名，并提供今日、近 7 天、近 30 天范围。日期按 UTC 划分，多天范围均包含当日；公共卡片数、隐藏卡片数和待处理推荐数显示当前状态，不是所选历史区间的快照。

首页每次加载会尝试上报一次访问，刷新会重复计数；点击公共卡片时上报其公共 ID。它不是独立访客数，不计入个人站点击，不上传私有收藏列表或收藏动作。最爱区里的公共卡片点击仍属于公共点击，不附带该卡是否被收藏的信息。统计失败不会阻塞导航；脚本屏蔽、网络失败和请求限流均可能使计数少于实际活动。

事件由 `POST /market/api/navigation/events` 接收，D1 只累计 UTC 日期和公共卡片 ID 对应的次数，不保存逐次访问日志、原始 IP 或稳定访客身份；短期限流使用按分钟轮换的加盐 IP 哈希。站长通过鉴权的 `GET /market/api/navigation/analytics` 读取汇总，`days` 参数只接受 `1`、`7`、`30`。卡片后来隐藏或删除，历史点击仍保留。

新统计表创建且相关代码部署后才开始计数，不回填或推算部署前的访问。预览与正式统计各自存储在对应 D1，不相互混合。

## 数据库迁移与发布

2026-10-10 攻略文档、页脚调整与 PoE2 Lens 收录没有新增迁移，不修改后台覆盖记录或存储结构。本轮已获正式发布授权，按预览检查、正式 PR、部署及只读验收流程推进；不重跑以下历史迁移。

迁移按编号增量执行，保留原有市集、天赋、登录及会话数据；`0005` 除去重和补缺失作者标注外，不覆盖现有目录内容：

| 迁移                                    | 用途                                                           |
| --------------------------------------- | -------------------------------------------------------------- |
| `0001-navigation-submissions.sql`       | 用户推荐与投稿限流                                             |
| `0002-navigation-catalog.sql`           | 持久化目录覆盖记录和删除标记                                   |
| `0003-navigation-analytics.sql`         | 每日访问、每日点击与短期限流                                   |
| `0004-guestbook.sql`                    | 留言、审核状态、站长回复与投稿限流                             |
| `0005-navigation-directory-refresh.sql` | 为重复正则工具写删除标记，给缺失作者的折扣站覆盖记录补“个人站” |

先完成本地检查，再备份预览环境并执行缺失迁移。下面为仓库根目录下的 PowerShell 示例，备份文件使用时间戳，保持未跟踪：

```powershell
$navigationBackupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
New-Item -ItemType Directory -Force .local | Out-Null
npx wrangler d1 export poe2-page-preview --env preview --remote --output ".local/navigation-preview-$navigationBackupStamp.sql"

# 仅执行尚未安装的迁移，已安装的 0001–0003 可跳过
npx wrangler d1 execute DB --env preview --remote --file migrations/0001-navigation-submissions.sql
npx wrangler d1 execute DB --env preview --remote --file migrations/0002-navigation-catalog.sql
npx wrangler d1 execute DB --env preview --remote --file migrations/0003-navigation-analytics.sql
npx wrangler d1 execute DB --env preview --remote --file migrations/0004-guestbook.sql
npx wrangler d1 execute DB --env preview --remote --file migrations/0005-navigation-directory-refresh.sql
```

将代码推送到 `preview`，等待本次提交的 GitHub 和 Cloudflare 构建结果，完成预览只读检查后，才备份和迁移正式环境，并合并到 `main`：

```powershell
$navigationBackupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
npx wrangler d1 export poe2-market --remote --output ".local/navigation-production-$navigationBackupStamp.sql"

# 仅执行尚未安装的迁移，已安装的 0001–0003 可跳过
npx wrangler d1 execute DB --remote --file migrations/0001-navigation-submissions.sql
npx wrangler d1 execute DB --remote --file migrations/0002-navigation-catalog.sql
npx wrangler d1 execute DB --remote --file migrations/0003-navigation-analytics.sql
npx wrangler d1 execute DB --remote --file migrations/0004-guestbook.sql
npx wrangler d1 execute DB --remote --file migrations/0005-navigation-directory-refresh.sql
```

每次确认备份命令和迁移命令成功后再继续下一步。`0005` 必须在 `0002` 已创建目录覆盖表后执行，并记录已执行状态；不要把迁移当作每次部署的重置脚本。它保留已有非空作者标注，对旧排序生成的重复正则覆盖记录也写入删除标记。Cloudflare Builds 只构建和部署代码，不会自动执行这些 SQL 文件。新本地环境和自动浏览器测试继续用 `apps/market/schema.sql` 初始化全部表，已有线上环境使用迁移文件。代码回退不删除新表，也不撤销后台目录修改、去重删除标记、投稿、留言、回复或统计。

修改导航交互后运行 `npm run check:all`，并运行两个环境的部署干跑。服务端测试使用一次性 SQLite，浏览器验收使用一次性本地 Worker/D1；检查背景与毛玻璃底板、三档信息和列数、分类筛选、作者与语言标记、动态目录、收藏隔离、公共目录编辑与排序、隐藏/删除、推荐发布、JSON 备份、统计、留言审核回复及失败重试等行为。最终测试及发布是否成功，以当前提交对应的实际运行结果为准。

线上验收只做页面与 API 的只读检查，例如 GET 首页、公共目录、已公开留言和鉴权响应。`npm run smoke -- https://preview.poe2.page` 检查匿名 `/admin` 登录跳转、旧后台路径跳转和管理 API 的 403；不会登录、执行前端脚本或发送写入请求。不要在线上创建测试卡片、修改排序、删除数据、提交模拟推荐、留言、回复或统计事件，也不要把自动浏览器写入测试指向预览或正式域名。迁移、正常站长编辑和发布属于明确的管理操作，不能混作验收测试。
