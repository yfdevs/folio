# @folio/ui

Folio 的业务 UI 包：资源组合组件、应用样式以及按功能分组的工具界面。主入口导出 SheetPage，`@folio/ui/doc` 独立导出 DocPage 并按需加载。通用控件独立位于 [`@folio/components`](../components/README.md)，本包的 src/components 保留资源与编辑器业务组合。

当前组件源自 Jiange 应用 UI：https://github.com/ZSeven-W/jiange ，Copyright (c) 2026 ZSeven-W。原许可在 LICENSE，原始提交与集成文件基线见 SOURCE.json。内部模块别名已转换成相对路径，项目展示名称与保存提示经过产品适配。

可以直接定制本包，重命名不改变上游许可。`SOURCE.json` 保留来源追溯信息；更新上游时逐项审阅并合并差异，避免覆盖本地定制。该包不局限于表格，也不在尚无实现时创建其他工具的空壳。

## 模块约定

`entry.ts` 是表格页面公开入口，`@folio/components` 提供公共控件，`pages/sheet/` 存放表格功能，`lib/http.ts` 统一 JSON 传输与错误类型。表格协议来自 `@folio/core/sheet`，`lib/api.ts` 与 `lib/sheet-history-api.ts` 继续转发原类型入口。

静态样式优先使用 Tailwind 和 `@folio/components/styles`；动态坐标与尺寸保留 inline style。模型逻辑独立于页面组件，新增回归测试直接导入模型。详细边界见 [架构规范](../../docs/architecture.md)。

云文档模块位于 `pages/doc/`：`doc-page.tsx` 编排界面，`doc-toolbar.tsx` 与 `doc-slash-menu.tsx` 提供编辑入口，`doc-session.ts` 管理 Yjs 网络会话和在线光标，`doc-cache.ts` 保存隔离的离线快照，`doc-format*.ts` 通过 Jiange SDK 转换文件，`doc-panels.tsx` 提供评论、分享和版本面板。编辑器内核使用 Tiptap，中文输入、选区、粘贴与撤销交给编辑器处理。

文档阅读区使用 760px 外宽、680px 正文宽度与 16px / 1.75 正文字号，章节、段落和内容容器分别控制间距。`doc-code-block.tsx` 在原有 codeBlock schema 上提供语言、复制、行号与本地换行控制；Shiki 核心、浅色主题及语言语法按需加载，token 仅以 ProseMirror decorations 显示，不参与 Yjs 数据与文件导出。支持 16 种常见语言；未知语言、加载失败或超过 100,000 字符的单块代码保留纯文本编辑。语言切换 200ms 淡入，尊重减少动态效果设置；阅读模式保留复制和换行操作。

正文内容采用紧凑排版：引用仅保留细竖线，表格仅保留横向分隔；代码块使用单层浅灰底、6px 圆角与紧凑内边距，不叠加外框和工具栏分隔线。正文间距由直属块的单向 flow 统一管理，具体尺度和参考来源见 [文档正文排版](../../docs/doc-typography.md)。
