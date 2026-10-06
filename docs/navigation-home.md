# 首页导航、站长管理与访问统计

首页品牌为 Poe2.page，按「最爱的网站 → 常用网站 → 工具目录」排列。点击星标将网站移到第一层；取消后返回原分类。常用网站使用经过核对的外部链接，本站市集、天赋、攻略和社区正则工具保留在工具目录。

## 代码职责

- `apps/home/src/pages/Home.tsx`：页面组合、搜索和弹窗切换。
- `src/components/WebsiteCard.tsx`、`AddWebsiteDialog.tsx`、`CardSizeControl.tsx`：复用卡片、新增表单和顶栏尺寸切换；不直接操作数据库。
- `apps/home/data/navigation.ts`：服务端默认公共目录，包含名称、网址、简介、功能要点、语言、分类、已核实个人站作者、插画、分组和顺序；`src/data/navigation.ts` 保留兼容导出。日常公共目录维护通过站长后台完成。
- `src/hooks/useWebsiteCatalog.ts`、`src/lib/website-catalog.ts`：从公开 API 加载目录，处理校验、失败重试和页面重新获得焦点时刷新。
- `src/hooks/useNavigation.ts`：当前浏览器偏好、收藏与新增网站流程。
- `src/lib/navigation.ts`、`submissions.ts`：存档解析及请求；`shared/navigation-validation.ts` 为前后端共用的输入校验。
- `src/styles/home.css`：导航与弹窗样式。后台使用独立的 `navigation-admin.css`。
- `src/pages/NavigationAdmin.tsx`、`components/navigation-admin`：公共目录、用户推荐和访问统计的页面组合与管理组件。
- `src/hooks/useCatalogAdmin.ts`、`useNavigationSubmissions.ts`、`useNavigationAnalytics.ts`：分别维护目录写入、推荐管理和统计请求状态。
- `src/lib/catalog-admin-api.ts`、`catalog-backup.ts`、`navigation-analytics.ts`：目录请求、JSON 备份与聚合事件上报。
- `apps/home/server/navigation-api.ts`、`navigation-catalog-api.ts`、`navigation-analytics.ts`：投稿、公共目录与聚合统计 API；管理读取及公共目录写入继续验证现有站长会话。
- `apps/home/shared/navigation-catalog.ts`、`navigation-analytics.ts`：前后端共享的目录与统计契约及输入校验。

顶栏提供带图标的大、中、小卡片按钮，点击即可切换并保存当前浏览器的选择，无需打开设置弹窗。小卡显示名称、图标、语言和操作；中卡增加简介、网址，以及已核实个人站的作者；大卡再增加功能要点、分类，内置工具卡保留插画。工具目录在桌面的大、中模式为两列，小模式为四列；手机分别为一列、一列和两列。

首页使用 `/home/world.webp` 作为游戏背景。`.directory-panel` 是包住最爱、常用网站、工具目录三个区块的一整块半透明毛玻璃底板；页头搜索、通知、待提交提示和页脚位于底板之外。顶栏、底板与卡片均保留半透明背景和模糊效果，自动验收检查浏览器实际计算的背景透明度与非零 `backdrop-filter`，防止构建时只留下无效前缀导致模糊失效。

作者仅标注在已有明确信息的个人网站卡片内，使用纯文本 `.website-author`，不增加外部链接。例如流放 Codex 在中、大卡显示 `domistae`，小卡省略。未核实作者的网站不推测归属，也不将某个个人站作者标成整站作者。页脚只显示 Poe2.page 与非官方玩家导航说明；攻略来源与 MIT 许可继续保留在攻略页面、README 和许可证文件中。

语言标记为繁（繁体中文）、简（简体中文）、En（英文）、全（已确认支持简体、繁体及英文），统一使用 13px 正常字重标签放在卡片右上角，三档尺寸均显示；按实际入口和网站支持情况维护，不凭名称猜测。

## 动态公共目录

首页通过 `GET /market/api/navigation/catalog` 动态读取当前可显示的公共卡片。接口按目录分组与排序值返回，不包含隐藏或已删除卡片。页面初次加载及重新获得焦点时更新目录；读取失败会显示重试入口，保留当前页面上一次成功加载的内容和个人网站。首次加载失败时不回退到内置默认卡片，以免重新展示已被站长隐藏或删除的条目。

服务端以 `apps/home/data/navigation.ts` 为默认数据，按稳定 `id` 合并 D1 的 `navigation_site_overrides`。后台新增和修改写入覆盖记录，隐藏写入 `hidden`，删除写入删除标记（tombstone）。已有覆盖记录和删除标记优先于代码默认数据，因此重新部署不会把后台修改重置，也不会让已删除的默认卡片复活。没有覆盖记录的默认条目仍可随代码更新。

公共目录编辑保留卡片 ID。个人最爱只保存 ID，后台隐藏或删除不会清除浏览器中的这些 ID：条目不可见时不显示对应最爱卡片，同一 ID 重新显示后仍可按原收藏呈现。用户自己新增的网站与公共目录分开，不受后台公共卡片删除影响。避免在默认数据维护中随意重命名 ID。

## 数据边界

作者标注按站点公开信息核对，仅用于相应卡片（2026-10-06）：[流放工坊](https://cnpoe.com/poe2)、[domistae 原作仓库](https://github.com/domistae/poe2-leveling)、[poe.ninja 作者说明](https://poe.ninja/support)、[白菜工坊](https://www.poe2ggg.com/)、[FilterBlade 团队说明](https://www.filterblade.xyz/?game=Poe2)。白菜工坊只确认是个人开发，未填写推测的作者名；未核实作者的站点不加署名。

`poe2.page.navigation.v1` 是新增的 localStorage 键，保存卡片大小、最爱 ID 和个人网站。与剧情进度、市集及天赋存档的键分开。不同浏览器或设备之间不自动同步；同浏览器同域名标签页会同步。清除浏览器站点数据也会清除这些个人设置。

新增网站时表单明确提示：网站信息会提交给站长，个人最爱列表不会上传。个人网站不会自动写入公共导航，也不会影响其他用户。保存失败时不发送投稿；网络提交失败时保留个人网站，首页出现「待提交网站」区域，点击「重试提交」即可重送。全部送达后该区域自动消失，刷新也会保留尚未送达的记录。原始存档损坏时先保留原文；用户后续主动修改前会将原文备份到同名前缀的 `.recovery.<时间>` 键，备份失败则停止写入。

每次提交只包含名称、网址、简介和语言，服务端不抓取用户网址。短期重复网址在数据库中去重，匿名接口统一返回接受结果，不透露其他用户是否提交过该网址。限流使用加盐 IP 哈希，每小时最多 20 次；不保存原始 IP、不上传浏览历史。

## 站长管理

站长直接在地址栏打开 `/market/navigation-admin`；普通访客的首页、市集及天赋页面不显示站长登录或管理入口。服务端会将未登录访问重定向到 `/market/login?next=/market/navigation-admin`，使用原有站长密码登录后返回后台。后台页面与收件箱 API 均验证会话身份，隐藏链接不代替鉴权。

「网站卡片」为默认页签，管理当前完整公共目录，包括隐藏卡片。站长可新增、编辑名称、网址、简介、语言、分类、图标短字、作者标注、功能要点、插画、归属目录和显示状态；上移、下移按所属分组的完整顺序处理，搜索和筛选不会把其他卡片从排序请求中遗漏。公共目录最多 500 张卡片，规范化后重复的网址会被拒绝，默认内置工具也可由站长编辑、隐藏或删除。

保存得到服务端成功响应后才显示已保存并关闭编辑器；失败保留输入，供修正或重试。切换处理用户推荐不会覆盖当前编辑稿，须先选择保留当前编辑稿或明确放弃后再添加推荐。删除需在页面再次确认，隐藏和删除都不会修改访客浏览器中的收藏记录。会话失效时提示重新登录。

「用户推荐」保留按待查看、已查看、已忽略或全部筛选，以及分页、标记和删除匿名投稿的功能。点击「加入公共目录」仅打开预填编辑器，站长核实并点击「保存并发布」后才写入公共目录。发布不自动改变推荐的审核状态，避免发布成功与状态写入失败相互混淆。删除推荐记录不会删除用户浏览器中的网站，收件箱内容不提供给未登录访客。

「导出目录备份」下载当前已加载的完整有效目录，包括隐藏卡片、排序、作者、功能要点和插画配置，不受当前搜索或目录筛选影响。JSON 结构为 `{ version: 1, exportedAt: "ISO 时间", sites: [...] }`，建议先刷新目录再导出。只导出目录字段，不含密钥、用户推荐、私人收藏或统计；已删除条目的墓碑不在该快照内。当前不提供导入功能，备份全库或保留删除历史仍应使用 D1 SQL 导出。

## 聚合访问统计

「访问统计」展示首页访问次数、公共网站点击次数、每日趋势和点击前 20 名，并提供今日、近 7 天、近 30 天范围。日期按 UTC 划分，多天范围均包含当日；公共卡片数、隐藏卡片数和待处理推荐数显示当前状态，不是所选历史区间的快照。

首页每次加载会尝试上报一次访问，刷新会重复计数；点击公共卡片时上报其公共 ID。它不是独立访客数，不计入个人站点击，不上传私有收藏列表或收藏动作。最爱区里的公共卡片点击仍属于公共点击，不附带该卡是否被收藏的信息。统计失败不会阻塞导航；脚本屏蔽、网络失败和请求限流均可能使计数少于实际活动。

事件由 `POST /market/api/navigation/events` 接收，D1 只累计 UTC 日期和公共卡片 ID 对应的次数，不保存逐次访问日志、原始 IP 或稳定访客身份；短期限流使用按分钟轮换的加盐 IP 哈希。站长通过鉴权的 `GET /market/api/navigation/analytics` 读取汇总，`days` 参数只接受 `1`、`7`、`30`。卡片后来隐藏或删除，历史点击仍保留。

新统计表创建且相关代码部署后才开始计数，不回填或推算部署前的访问。预览与正式统计各自存储在对应 D1，不相互混合。

## 数据库迁移与发布

迁移为增量、幂等建表，保持原有市集、天赋、登录及会话数据不变：

| 迁移                              | 用途                         |
| --------------------------------- | ---------------------------- |
| `0001-navigation-submissions.sql` | 用户推荐与投稿限流           |
| `0002-navigation-catalog.sql`     | 持久化目录覆盖记录和删除标记 |
| `0003-navigation-analytics.sql`   | 每日访问、每日点击与短期限流 |

先完成本地检查，再备份预览环境并执行缺失迁移。下面为仓库根目录下的 PowerShell 示例，备份文件使用时间戳，保持未跟踪：

```powershell
$navigationBackupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
New-Item -ItemType Directory -Force .local | Out-Null
npx wrangler d1 export poe2-page-preview --env preview --remote --output ".local/navigation-preview-$navigationBackupStamp.sql"

# 已完成 0001 的环境可跳过这一条
npx wrangler d1 execute DB --env preview --remote --file migrations/0001-navigation-submissions.sql
npx wrangler d1 execute DB --env preview --remote --file migrations/0002-navigation-catalog.sql
npx wrangler d1 execute DB --env preview --remote --file migrations/0003-navigation-analytics.sql
```

将代码推送到 `preview`，等待本次提交的 GitHub 和 Cloudflare 构建结果，完成预览只读检查后，才备份和迁移正式环境，并合并到 `main`：

```powershell
$navigationBackupStamp = Get-Date -Format 'yyyyMMdd-HHmmss'
npx wrangler d1 export poe2-market --remote --output ".local/navigation-production-$navigationBackupStamp.sql"

# 已完成 0001 的环境可跳过这一条
npx wrangler d1 execute DB --remote --file migrations/0001-navigation-submissions.sql
npx wrangler d1 execute DB --remote --file migrations/0002-navigation-catalog.sql
npx wrangler d1 execute DB --remote --file migrations/0003-navigation-analytics.sql
```

每次确认备份命令和迁移命令成功后再继续下一步。Cloudflare Builds 只构建和部署代码，不会自动执行这些 SQL 文件。新本地环境和自动浏览器测试继续用 `apps/market/schema.sql` 初始化全部表，已有线上环境使用迁移文件。代码回退不删除新表，也不撤销后台目录修改、删除标记、投稿或统计。

修改导航交互后运行 `npm run check:all`，并运行两个环境的部署干跑。服务端测试使用一次性 SQLite，浏览器验收使用一次性本地 Worker/D1；覆盖背景与毛玻璃底板、三档信息和列数、作者与语言标记、动态目录、收藏隔离、公共目录编辑与排序、隐藏/删除、推荐发布、JSON 备份、统计和失败重试等行为。最终测试及发布是否成功，以当前提交对应的实际运行结果为准。

线上验收只做页面与 API 的只读检查，例如 GET 首页、公共目录和鉴权响应；不要在线上创建测试卡片、修改排序、删除数据、提交模拟投稿或模拟统计事件，也不要把自动浏览器写入测试指向预览或正式域名。迁移、正常站长编辑和发布属于明确的管理操作，不能混作验收测试。
