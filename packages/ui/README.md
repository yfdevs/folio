# @folio/ui

Folio 的 UI 包：公共组件、样式以及按功能分组的工具界面。当前入口导出 SheetPage；其他工具可在 src/pages 下独立增加，公共部分放在 src/components。

当前组件源自 Jiange 应用 UI：https://github.com/ZSeven-W/jiange ，Copyright (c) 2026 ZSeven-W。原许可在 LICENSE，原始提交与集成文件基线见 SOURCE.json。内部模块别名已转换成相对路径，项目展示名称与保存提示经过产品适配。

可以直接定制本包，重命名不改变上游许可。node scripts/sync-upstream.mjs --verify 可在根目录检查基线；--refresh 会覆盖相应源文件，应先保留本地定制。该包不局限于表格，也不在尚无实现时创建其他工具的空壳。
