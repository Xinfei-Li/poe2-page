# 数据、隐私与来源许可

## 数据保存在哪里

| 数据                                 | 保存位置                                                         | 边界                                                 |
| ------------------------------------ | ---------------------------------------------------------------- | ---------------------------------------------------- |
| 卡片尺寸、最爱 ID、旧版个人网站      | 当前浏览器 localStorage（`poe2.page.navigation.v1`）             | 不跨浏览器或设备同步，不上传服务器                   |
| 公共站点、编辑顺序和推荐档位         | GitHub 仓库 `src/data/sites.json`                                | 后台保存为 Git 提交，构建部署后生效                  |
| 目录版本和分类元数据                 | GitHub 仓库 `src/data/navigation.json`                           | 与站点数组组合为目录                                 |
| 联系方式与监控入口                   | `src/data/site-config.json`                                      | 公开展示的静态配置，不含密钥                         |
| GitHub OAuth 凭据                    | Cloudflare Worker Secrets，或本地未跟踪的 `.dev.vars`            | 不进入前端、源码、截图或 Wiki                        |
| 市集、天赋、剧情攻略的存档与公共数据 | 各独立项目（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`） | 不属于本仓库；同域名下的浏览器存档由各项目保持键兼容 |
| 旧 D1 数据库 `poe2-market`           | Cloudflare 账号中原样保留                                        | 本站 Worker 已不绑定，不读写                         |

本站没有数据库，也没有访客写入接口：原留言板、站长投稿与私密联系表单均已退役，联系方式改为弹窗中的静态渠道。浏览器中的收藏与设置只在本机，清除站点数据会一并清除；旧版本保存的个人网站仍会显示并可删除，但当前页面不再提供新增或导入入口。

## 公共目录与隐藏候选

公共导航由仓库中的[网站条目及其推荐档位](https://github.com/Xinfei-Li/poe2-page/blob/main/src/data/sites.json)与[目录版本和分类](https://github.com/Xinfei-Li/poe2-page/blob/main/src/data/navigation.json)组合而成。站长通过 Sveltia CMS 保存到 GitHub，构建部署后随首页提供公开条目。

隐藏候选保留在完整目录中供后台核实和编辑，不进入首页公开卡片、搜索或用途筛选，也不占每组默认六项的名额。隐藏仅控制导航展示：仓库是公开的，目录数据中不得填写私密信息。`scripts/validate-navigation.mjs` 会拒绝包含反馈、留言、会话等隐私字段的目录。保存及排序行为见[站长管理](https://github.com/Xinfei-Li/poe2-page/wiki/Administration)。

## 账号与权限

访客无需登录。后台远程编辑使用 GitHub OAuth：回调只向对 `Xinfei-Li/poe2-page` 具备写权限的账号返回令牌，OAuth 状态 Cookie 使用 HMAC 签名并带过期时间。后台界面及 `config.yml` 公开可读，隐藏入口不代替鉴权。迁移 Worker 时需要重新设置 Secret，平台不提供旧 Secret 明文读取。

## 来源与许可

仓库根目录的 [LICENSE](https://github.com/Xinfei-Li/poe2-page/blob/main/LICENSE) 为 MIT 许可，版权声明沿用原剧情攻略来源 [domistae/poe2-leveling](https://github.com/domistae/poe2-leveling)；攻略本身已拆分到独立项目。Sveltia CMS 通过 npm 依赖使用，版权与许可见其包内声明。图片、字体、游戏术语和第三方素材的权利归各自权利人，不能从代码许可推断素材授权。

外部卡片仅在有依据时标注个人作者，没有公开依据时不推测作者。本站只链接原入口，不抓取或重新发布外站内容；外站文档、表格、图片及其他内容的权利与许可仍归相应权利人。社区文档的作者或维护者标注不表示全部内容由该人独立创作；核实过来源不等于验证了全部内容或当前游戏版本。语言也不作为区服归属的推断依据。

页脚「第三方收录与隐私说明」说明：本站仅整理第三方公开网站链接，各站点内容、版本时效与版权归原站点及作者所有；星标收藏与卡片尺寸只保存在当前浏览器。需要下载第三方软件或客户端的条目会在卡片上标注，是否继续收录插件类工具见页脚「关于poe2.page，以及我的初衷」。

本项目为非官方玩家工具站，与 Grinding Gear Games 无隶属或背书关系。
