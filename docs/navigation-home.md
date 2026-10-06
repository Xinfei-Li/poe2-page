# 首页导航与个人网站

首页品牌为 Poe2.page，按「最爱的网站 → 常用网站 → 工具目录」排列。点击星标将网站移到第一层；取消后返回原分类。常用网站使用经过核对的外部链接，本站市集、天赋、攻略和社区正则工具保留在工具目录。

## 代码职责

- `apps/home/src/pages/Home.tsx`：页面组合、搜索和弹窗切换。
- `src/components/WebsiteCard.tsx`、`AddWebsiteDialog.tsx`、`NavigationSettings.tsx`：复用卡片、表单和设置；不直接操作数据库。
- `src/data/navigation.ts`：公共导航名称、网址、简介、语言与分类；维护公共目录时只修改此文件。
- `src/hooks/useNavigation.ts`：当前浏览器偏好、收藏与新增网站流程。
- `src/lib/navigation.ts`、`submissions.ts`：存档解析及请求；`shared/navigation-validation.ts` 为前后端共用的输入校验。
- `src/styles/home.css`：导航与弹窗样式。后台使用独立的 `navigation-admin.css`。
- `src/pages/NavigationAdmin.tsx`、`components/navigation-admin`、`useNavigationSubmissions.ts`：站长收件箱界面与状态。
- `apps/home/server/navigation-api.ts`：收件箱 API；站长身份继续由现有服务端会话验证。

卡片有大、中、小三档。大卡显示简介、网址和分类，中卡显示简介和网址，小卡仅保留名称、语言和操作。语言标记为繁（繁体中文）、简（简体中文）、En（英文）、全（确认支持多种语言）；按实际入口和网站支持情况维护，不凭名称猜测。

## 数据边界

`poe2.page.navigation.v1` 是新增的 localStorage 键，保存卡片大小、最爱 ID 和个人网站。与剧情进度、市集及天赋存档的键分开。不同浏览器或设备之间不自动同步；同浏览器同域名标签页会同步。清除浏览器站点数据也会清除这些个人设置。

新增网站时表单明确提示：网站信息会提交给站长，个人最爱列表不会上传。个人网站不会自动写入公共导航，也不会影响其他用户。保存失败时不发送投稿；网络提交失败时保留个人网站，并允许在设置中手动重试。原始存档损坏时先保留原文；用户后续主动修改前会将原文备份到同名前缀的 `.recovery.<时间>` 键，备份失败则停止写入。

每次提交只包含名称、网址、简介和语言，服务端不抓取用户网址。短期重复网址在数据库中去重，匿名接口统一返回接受结果，不透露其他用户是否提交过该网址。限流使用加盐 IP 哈希，每小时最多 20 次；不保存原始 IP、不上传浏览历史。

## 站长管理

从首页页脚进入 `/market/navigation-admin`，使用原有站长密码登录。后台可按待查看、已查看、已忽略或全部筛选，分页查看并标记、删除匿名投稿。删除后台记录不会删除用户浏览器中的网站。收件箱内容不会提供给未登录访客，也不会自动发布到公共目录。

公共目录的新增仍通过代码修改、预览验收和正式发布流程完成。需要把收到的推荐加入公共目录时，在 `src/data/navigation.ts` 中核实并添加。

## 数据库迁移与发布

新表只负责网站投稿及投稿限流，保持原有市集、天赋、登录与会话表不变。已有环境在首次发布本功能前执行一次幂等迁移：

```sh
npx wrangler d1 execute DB --env preview --remote --file migrations/0001-navigation-submissions.sql
# 预览验收通过后，再迁移正式环境并合并 main
npx wrangler d1 execute DB --remote --file migrations/0001-navigation-submissions.sql
```

新本地环境和自动浏览器测试继续用 `apps/market/schema.sql` 初始化全部表。代码回退不删除新表，也不回退投稿记录。

修改导航交互后运行 `npm run check:all`；服务端测试使用一次性 SQLite，浏览器验收使用一次性本地 Worker/D1。新增网站、收藏隔离、三档信息量、四种语言、站长管理、失败重试与损坏存档均有对应测试。禁止用这些写入测试直接操作正式站。
