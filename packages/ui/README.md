# @folio/ui

Folio 的 UI 包：公共组件、样式以及按功能分组的工具界面。当前入口导出 SheetPage；其他工具可在 src/pages 下独立增加，公共部分放在 src/components。

当前组件源自 Jiange 应用 UI：https://github.com/ZSeven-W/jiange ，Copyright (c) 2026 ZSeven-W。原许可在 LICENSE，原始提交与集成文件基线见 SOURCE.json。内部模块别名已转换成相对路径，项目展示名称与保存提示经过产品适配。

可以直接定制本包，重命名不改变上游许可。`SOURCE.json` 保留来源追溯信息；更新上游时逐项审阅并合并差异，避免覆盖本地定制。该包不局限于表格，也不在尚无实现时创建其他工具的空壳。

## 模块约定

`entry.ts` 是组件公开入口，`components/ui/` 提供公共控件，`pages/sheet/` 存放表格功能，`lib/http.ts` 统一 JSON 传输与错误类型。表格协议来自 `@folio/core/sheet`，`lib/api.ts` 与 `lib/sheet-history-api.ts` 继续转发原类型入口。

静态样式优先使用 Tailwind 和 `control-styles.ts`；动态坐标与尺寸保留 inline style。模型逻辑独立于页面组件，新增回归测试直接导入模型。详细边界见 [架构规范](../../docs/architecture.md)。
