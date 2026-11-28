# 浮层样式约定

公共菜单使用 `packages/ui/src/theme.css` 中的 `.ui-menu`，普通面板使用 `.ui-surface`，提示使用 `.ui-tooltip` 和 `ui-tooltip-in` 动画。组件通过 `menuPanel`、`MenuPortal` / `MenuPresence`、`DialogSurface` / `DialogBackdrop` 复用样式和动效。

表格菜单使用 `.sheet-menu`；工具栏使用 `.sheet-toolbar-*`，格式工具区使用 `.sheet-format-tools`。共享交互变量使用 `--ui-*`，应用基础色变量使用 `--app-*`；此次仅变更名称，颜色、尺寸、布局及动画参数不变。

菜单字体 12px、行高 18px、选项最低高度 24px、左右内边距 8px、相邻选项间距 2px。面板内边距 4px、圆角 8px、选项圆角 4px。菜单展开 120ms、收起 80ms，退出节点 inert，减少动态效果时遵循现有规则。

运行 `node scripts/audit-overlays.mjs` 检查菜单、listbox 和 dialog 是否复用共享样式；运行 `node scripts/audit-icons.mjs` 检查图标入口与样式。UI 类型检查使用 `pnpm --filter @folio/ui typecheck`。

`folio-appearance`、`folio-recent-colors` 是保留的 localStorage 键，不随样式名称迁移。公共资源图标入口为 `components/resource-icons.tsx`；包名、HTTP headers、品牌展示及 `SOURCE.json` 源记录保持不变。
