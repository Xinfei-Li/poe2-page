# 正式发布

## 环境

| 环境 | 分支   | Worker      | 数据库        | 网址                                                           |
| ---- | ------ | ----------- | ------------- | -------------------------------------------------------------- |
| 正式 | `main` | `poe2-page` | `poe2-market` | [poe2.page](https://poe2.page)、[xinfei.li](https://xinfei.li) |

项目采用单正式环境发布（已移除云端 `preview` 环境与 `preview.poe2.page`），日常开发通过本地 `npm run dev`、全量单测与 Playwright E2E 验证，正式上线后配合 Cloudflare Workers 版本回退（`wrangler rollback`）保障恢复能力。

方案 A 拆仓后的三个工具独立仓库（`poe2-market`、`poe2-atlas`、`poe2-leveling-guide`）各自以独立 Worker 挂载至 `poe2.page` 对应路径；`xinfei.li` 继续绑定 `poe2-page` Worker 提供四按钮入口，正式 `poe2.page/xinfei/` 返回 404。

## 发布检查与只读验收

```sh
npm run check:all
npm run deploy:check
npm run smoke -- https://poe2.page
npm run smoke:portal -- https://xinfei.li/
```

线上只读检查仅发送 GET，不执行页面脚本、不登录、不写入生产数据库。

## 首次配置与回退

- 设置管理员密码：`npx wrangler secret put ADMIN_PASSWORD`
- 备份生产 D1：`npx wrangler d1 export poe2-market --remote --output ".local/production-backup.sql"`（备份文件不提交 Git）
- 回退：在 Cloudflare Deployments 回退到已验证版本，或执行 `npx wrangler rollback` / Git revert。代码回退不会撤销 D1 数据变更。
