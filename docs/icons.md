# Solar 图标规范与检索记录

Folio 的业务图标默认使用 `@iconify-icons/solar` 的 **Linear** 款式，集中从 `packages/ui/src/components/icons.tsx` 导入。表格格式工具使用该入口内经审核的 Tabler 本地图形（MIT），不得在业务组件中另行引入图标库。资源类型的兼容名称由 `components/resource-icons.tsx` 提供，同样使用 Solar。图标在构建时打包，不依赖在线图标服务。

已检查工具栏、侧栏、工作表菜单、单元格下拉、弹窗、分享、文件类型、文档引用及编辑器菜单。旧 Material Symbols 依赖已移除；零散的自绘文件图标、标题图标、拖拽点、勾号、展开折叠和缩放文字按钮均已替换。

- 工具栏与纯图标按钮的图标通常为 18px，侧栏按钮点击区域为 28px。
- 字体样式操作行的六个图标统一为 16px、按钮 24px；字形按视觉基线校准。字体与单元格样式区使用不随图标缩放变化的 1.25px 线条，避免同一排图标粗细不一致。
- 字体颜色和填充按钮使用 Solar 图标，颜色指示条位于按钮外侧左边，高 12px，宽约 3.33px，图标在按钮内居中。
- 颜色继承 `currentColor`，资源类型图标可使用现有语义颜色，不额外绘制实心底块。
- 保留的原生 SVG 只用于图表、迷你图、引用关系布局、水印和单元格边框效果预览。这些是数据图形与设置预览，不作为其他图标库使用。

执行 `node scripts/audit-icons.mjs` 可检索非 Solar 导入、混用其他款式、绕过公共入口、未经核对的内嵌 SVG 和文字图标。该检查已加入 `pnpm run verify`。

## 来源

Solar 图标通过 [@iconify-icons/solar](https://www.npmjs.com/package/@iconify-icons/solar) 使用，许可为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。原项目和 SDK 的许可、来源说明继续保留于 `THIRD_PARTY_LICENSE.txt` 与 `packages/ui/LICENSE`。
