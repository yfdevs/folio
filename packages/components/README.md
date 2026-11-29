# @folio/components

Folio 的基础组件包，供 `apps/web`、`@folio/ui` 及其他前端包复用。这里不依赖 `@folio/ui`、`@folio/core`、编辑器 SDK、接口或工作台状态。业务组件仍归属自己的功能目录。

## 使用

在消费包的 `dependencies` 添加 `"@folio/components": "workspace:*"`。组件按需导入，样式在应用入口导入一次：

```tsx
import { Button, Input, Select, ConfirmDialogHost } from "@folio/components";
import { Search } from "@folio/components/icons";
import { cn } from "@folio/components/utils";
import "@folio/components/styles.css";

<Button variant="primary" onClick={save}>保存</Button>
<Input aria-label="名称" value={name} onChange={event => setName(event.target.value)} />
```

当前包通过源码 exports 供工作区使用，消费者需要 React 19 和 Tailwind CSS 4，并通过 Vite 的 Tailwind 插件处理 CSS。`base.css` 已通过 `@source "./"` 显式注册组件源码，避免 workspace 包被自动扫描忽略。使用 `@folio/ui/styles.css` 的应用已经包含本包样式，无需重复导入。独立应用的字体与页面高度由宿主配置；Allo 字体文件继续由 `@folio/ui` 托管。

## 入口与边界

| 入口                                        | 内容                                                                                                                                                                               |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@folio/components`                         | Button、Input、IconButton、Select、Tooltip、SegmentedControl、ViewState、Drawer、ColorPalette、ColorToolIcon、AnimatedIcon、菜单与弹窗 Surface / Portal、确认框 API 和公开属性类型 |
| `/button`、`/input`、`/select` 等同名子入口 | 单一组件，避免依赖内部目录结构                                                                                                                                                     |
| `/menu`、`/dialog`、`/drawer`               | 组合式浮层及其生命周期                                                                                                                                                             |
| `/confirm-dialog`                           | ConfirmDialogHost 与 ask / askText / askArea；应用根部挂载一个 Host                                                                                                                |
| `/icons`、`/resource-icons`                 | 共享 SVG 渲染器与图标，独立入口便于按需使用                                                                                                                                        |
| `/styles`、`/utils`、`/menu-keyboard`       | Tailwind 控件样式、cn、菜单键盘行为                                                                                                                                                |
| `/styles.css`                               | 独立应用的 Tailwind、主题 token 和公共浮层样式                                                                                                                                     |
| `/base.css`、`/theme.css`                   | 供 `@folio/ui/styles.css` 按既有顺序组合，不单独替代完整样式入口                                                                                                                   |

## 命名与新增规则

- 文件采用 `kebab-case`，组件采用 `PascalCase`，公开属性类型采用 `组件名Props`。原 `panel-icon-button` → `icon-button` / `IconButton`，`drawer-motion` → `drawer` / `Drawer`，`ask` → `confirm-dialog` / `ConfirmDialogHost`，`menu-motion` / `dialog-motion` → `menu` / `dialog`。动画属于组件实现，不作为普通组件的文件后缀。
- `Button` 使用 `primary`、`secondary`、`ghost`、`danger` 语义 variant，默认 `type="button"`；表单提交显式设置 `type="submit"`。`IconButton` 必须提供 `aria-label`，并自动提供 Tooltip。
- 通过 `className` 与 `cn` 覆盖静态样式，避免拼接冲突类。按钮、输入框转发原生属性与 ref；Select 保留受控 value / onChange API。
- 静态布局、尺寸、间距和状态优先用 Tailwind。CSS 保留主题 token、跨组件角色选择器、公共阴影和关键帧；坐标、用户颜色及动态网格列数保留 inline style。不要通过运行时字符串拼接构造 Tailwind 类。
- 菜单保持 28px 最低选项高度和 2px 相邻间距，内容宽度 132–240px，保持焦点恢复、Esc、键盘导航及 reduced-motion 行为。复杂面板可用 `data-menu-sizing="panel"` 保留专用尺寸。
- 编辑器工具栏的专用样式归属 `@folio/ui` 的 `components/editor-control-styles.ts`。资源 Header、分享对话框、模板选择器等依赖资源语义或接口的组合组件归属 `@folio/ui`，不塞入基础包。
- 新增公共组件必须补充公开导出；组件包内部相对导入，包外只使用 exports，禁止跨包引用 `src/`。

`@folio/ui/dialogs` 和 `@folio/ui/view-state` 保留旧公共入口，其中 `AskHost` 是 `ConfirmDialogHost` 的兼容名称；项目内部已迁移到新包，不再保留逐文件转发。

## 来源与验证

部分控件及图标从本项目既有 `@folio/ui` 抽取，遵循随包保留的 [LICENSE](./LICENSE)。上游仓库、提交及原始基线仍记录在 `packages/ui/SOURCE.json`；迁移文件对应关系见 [SOURCE.json](./SOURCE.json)，图标许可证继续在应用 public/licenses 分发。

运行 `pnpm --filter @folio/components typecheck`；完整检查使用根目录 `pnpm verify` 和 `pnpm typecheck`，包括组件依赖边界、公共入口及原有交互回归。
