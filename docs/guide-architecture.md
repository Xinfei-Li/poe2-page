# 剧情攻略：为后续结构改造准备

## 当前分层

- `apps/home/guides/pages`：各章节与指南的 HTML 内容。暂时保留当前布局和操作方式。
- `guides/data/chapters.json`：章节清单、输出文件名、进度存储键及重置提示名称。
- `guides/styles`：共享基础样式、清单样式、攻略目录和制作/终局页面样式。`guide-content.css` 统一维护提示区、正文注释和攻略预览卡片，HTML 使用语义类，卡片颜色通过 `--preview-accent` 继承。
- `guides/scripts`：进度读写、主题与字号、首屏主题初始化、制作页导航和原有统计脚本。
- `guides/assets`：攻略图片与分享图片。
- `guides/reference`：原始 CSV 参考资料。

`apps/home/scripts/copy-guides.mjs` 读取章节清单，把内容输出到原来的根路径，并根据清单生成 `assets/guide-config.js`。源码移动不会导致旧书签失效。页面加载脚本的相对顺序保持不变；主题初始化仍在首屏前执行。

## 必须保持的兼容契约

1. `chapters.json` 中的 `file` 是现有公开网址。要改网址时，先安排永久跳转。
2. `storageKey` 对应用户浏览器里已保存的进度。不能只为了命名整齐就改掉它。
3. HTML 中的 `data-step` 是步骤身份，不是当前显示次序。移动步骤时保持其值；新增步骤使用未占用编号。
4. 历史页面可能存在重复编号，本次原样保留；后续如需纠正，要先定义进度迁移策略，避免将已完成状态错误赋给别的步骤。
5. 保留进度导入/导出协议、主题键 `poe2-theme` 和字号键 `poe2-font-scale`。
6. 当前脚本依赖 `.step`、`.step-check`、`.step-content`、进度条与区域节点等 DOM 接口。按钮通过 `data-progress-action`、`data-theme-action` 声明操作，由各自脚本委托处理点击；修改按钮内容或位置不需要写内联 JavaScript。改布局时检查 `progress.js` 使用的选择器，保留链接点击、文字选择和区域批量勾选的行为。
7. 页面中不写 `style` 或 `on*` 属性。静态外观维护在 CSS 中，导入框使用 `hidden` 状态；进度百分比和用户字号等运行时数值仍由脚本设置样式。

`tests/fixtures/guide-progress.json` 冻结了整理前的步骤编号和存储键；`tests/guides.test.mjs` 验证整理后没有丢失。后续确实需要改变契约时，应同时增加迁移测试，再有意更新基线。

## 下一次改结构的建议顺序

先明确新的章节导航、页面分区和手机布局；然后拆出共享导航、页头和章节容器，再逐章迁移正文。若决定把内容进一步改成 JSON/Markdown 数据，可保持上述步骤 ID 和存储键不变，让渲染方式与进度逻辑独立演进。

本次建立独立目录、章节清单、共享样式和外部事件处理，并增加兼容性检查，没有提前替你决定新的攻略设计。
