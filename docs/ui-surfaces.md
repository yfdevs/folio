# 浮层统一记录

公共菜单外观参考 [Ant Design Dropdown](https://ant.design/components/dropdown/)，按项目要求缩为紧凑尺寸：字体 12px、行高 18px、选项最低 24px、左右内边距 8px、相邻选项间距 2px。面板内边距 4px、圆角 8px、选项圆角 4px。普通 hover 为浅灰色，选中浅蓝色，选中 hover 更深蓝色；阴影使用同一组 token。不依赖 Ant Design 组件。

`theme.css` 的 `.folio-menu` 覆盖普通选项、单选菜单和 listbox 选项；各组件只保留布局。`MenuPortal` / `MenuPresence` 负责 120ms 展开、80ms 收起（仅淡入，不移动或缩放内容），退出时 inert、禁止拦截指针。`DialogSurface` / `DialogBackdrop` 负责统一面板和遮罩，`DialogPresence` / `SurfacePortal` 保留退出动画。减少动态效果时取消位移。

| 区域         | 菜单 / 面板入口                               | 共用能力                                 |
| ------------ | --------------------------------------------- | ---------------------------------------- |
| 工具栏       | 文件、插入、字体、字号、边框、数字格式、冻结  | menuPanel / MenuPortal                   |
| 字体与填充色 | 48 色、自动 / 无填充、最近使用、自定义 HEX    | menuPanel / ColorPalette / MenuPortal    |
| 工作表       | 列表与工作表操作菜单                          | menuPanel / MenuPortal                   |
| 函数         | 常用函数、补全、参数提示                      | menuPanel / MenuPortal                   |
| 网格         | 右键菜单、单元格内下拉                        | folio-menu / MenuPortal 或 MenuPresence  |
| 页面右上角   | 更多操作                                      | folio-menu / MenuPresence                |
| 表单选择     | 打印、侧栏、图片、迷你图、分享设置            | Select / MenuPortal                      |
| 筛选         | 搜索、排序、复选列表、确认取消                | DialogSurface / 统一表单样式             |
| 统计         | 选区统计面板                                  | DialogSurface / SurfacePortal            |
| 确认与输入   | 重命名、删除确认、多行输入                    | AskHost / DialogSurface / DialogPresence |
| 其他弹窗     | 查找替换、XLSX 导入、打印、图片、迷你图、分享 | DialogSurface / DialogPresence           |

运行 `node scripts/audit-overlays.mjs` 检查表格页面和组件目录中的菜单 / listbox / dialog 标记，防止新增独立面板样式。已加入 `vp run verify`。它不替代视觉检查；颜色色块和筛选复选框仍保留各自的交互结构。

浏览器实际核对过：六类工具栏菜单与打印 Select 的选项均为 12px / 24px，菜单圆角 8px；右键菜单也一致。验证了自定义短 HEX 展开、最近使用、父子弹窗 Esc、退出浮层 inert、390px 手机视口以及 reduced-motion。

多选优化：数据变更时建立非空单元格统计索引，选区移动只扫描该索引；缓存显示文本和图表渲染，忽略无变化的协作者回执；拖选按动画帧合并，松手同步提交最后一个落点。验证 B2:E6 的最终选区和统计正确，大面积空白选择不再逐格扫描。

行列编号右键菜单共用 MenuPortal；单元格下拉、列筛选和工作表菜单入口使用无背景图标。菜单不预留滚动条空位，保持左右内边距一致；工作表箭头只打开对应菜单，不切换当前工作表。

右侧设置使用 SheetPanelDrawer：普通面板 400px、透视表 440px，小屏不超过视口。抽屉覆盖表格，不改变网格宽度；220ms 滑入、160ms 滑出，减少动态效果时取消位移。退出节点 inert，不拦截点击；支持 Esc、移动端遮罩关闭和焦点恢复。标题与当前区域、功能导航固定，内容独立滚动；切换功能重置滚动位置。表单分组与规则卡片共用 panelSection / panelRuleCard，输入和选择器统一 28px 高。
