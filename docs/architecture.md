# 架构与维护规范

## 依赖方向

```text
web ──> ui ──> core ──> sheet-sdk / yjs
 │       │
 └───────┴──> components ──> React / Motion / Tailwind
server ──> service ──> core
Node / Electron ──> service ──> client
外部程序 ──> client ──> HTTP API v1
```

`core` 不导入 UI、React 或应用代码。表格协议类型属于 `core/sheet`；UI 的旧类型入口继续转发，保证已有调用方兼容。文档元数据和权限类型也归属 core，服务端不依赖 UI 包。`client` 保持独立，不依赖内部 UI 或工作簿引擎。

## 应用边界

浏览器 `main.tsx` 只组合启动。`workspace-session.ts` 解析房间链接并恢复访客身份；`workspace-transport.ts` 注入房间请求头和 WebSocket 参数；`workspace.tsx` 管理名称输入与工作台展示。访客 ID 持久保存在同源 localStorage，首次初始化迁移旧的 sessionStorage ID；支持 Web Locks 时串行化多标签首次创建。每个标签保留独立 WebSocket 连接，服务端按用户去重头像并选用最近活动连接的光标，关闭一个标签不会移除其他标签的在线状态。网络适配在首次请求前安装一次，后续请求读取当前名称。UI 的 JSON 请求共用 `lib/http.ts`，保留统一的错误类身份、状态码和错误详情；历史接口在调用时增加自身协议头。

`apps/server/src/index.ts` 仅将环境变量适配到 `@folio/sdk` 并处理退出信号，仓库独立应用继续使用原数据路径。服务实现统一位于 `packages/sdk/src/`：公开 `index.ts` 提供 `startServer()`、配置校验、监听失败清理和绑定实例的客户端；CLI 单独负责参数与进程信号。导入公开模块不会启动监听或注册进程钩子。

服务包内的 `app.ts` 创建 Express 应用并挂载 `routes/` 与 `middleware/`；`server.ts` 负责组合 HTTP / WebSocket 并提供统一关闭方法。`workspace/` 聚合接口、快照迁移、元数据、身份校验和行列引用变换；`http/` 聚合响应及请求体处理，`collaboration/` 聚合持久化与两种同步协议。`collaboration/rooms.ts` 负责 Y.Doc 生命周期、原子文件替换及广播；`collaboration/sync.ts` 保留旧 `/sync` 协议；`http/static.ts` 提供静态文件和 SPA 回退。`workspace/cells.ts` 承接单元格批次、幂等回执、冲突与编辑历史，HTTP 层只适配请求和响应。工作簿 API 的业务提交仍通过统一保存路径完成，避免两个 API 各自修改版本和广播。

不要顺便重命名存储键、HTTP 请求头、WebSocket 消息、Yjs map 或房间格式。这些都是已有数据和客户端使用的协议。

## 表格模块

`sheet-page.tsx` 负责页面编排和交互状态，现有公开导出保持兼容。独立逻辑进入按职责命名的模块：

| 模块                                  | 职责                                     |
| ------------------------------------- | ---------------------------------------- |
| `sheet-cell-presentation.ts`          | 单元格规则与展示结果缓存                 |
| `sheet-gpu-cache.ts`                  | 当前可见帧的 GPU 静态结果与边框缓存      |
| `sheet-selection-scheduler.ts`        | 拖选和填充的同值去重、逐帧合并与松手提交 |
| `sheet-offline.ts`                    | 网络错误分类、离线增量叠加               |
| `sheet-style.ts`                      | 样式补丁语义及公式文本布局               |
| `sheet-virtual-window.ts`             | 网格尺寸约定、Fenwick 虚拟窗口计算       |
| `sheet-collab.ts`                     | 远端增量、冲突处理与协作者选区           |
| `workbook-engine.ts`                  | SDK 计算与工作簿转换                     |
| `sheet-rules.ts` / `sheet-outline.ts` | 验证、条件格式、保护和分组               |

新模块应有明确领域名，避免把无关函数堆进 `utils`，也不要为了目录层级创建空壳或逐文件转发。功能内部先保持相邻放置；继续拆分大型页面时按状态所有权、订阅与事件生命周期提取 hook 或组件，避免用几十个参数包装原有耦合。

## 样式约定

页面、面板与图层的加载 / 失败 / 空状态共用 `ViewState`，按布局传参，避免再分别维护 spinner、居中容器和动效。错误状态必须先于缺少数据的兜底加载判断，避免请求失败后永久停留在 loading。

静态布局、间距、尺寸和交互状态优先使用 Tailwind。主题 token 保持在 `theme.css`，公共控件样式复用 `@folio/components/styles`，弹窗与菜单复用公共 Surface / Portal。网格坐标、行高列宽、用户颜色和图表位置等运行时值使用 inline style；不能用动态拼接的 Tailwind 类替代，因为扫描器不能保证生成它们。

图表拖动以请求身份追踪待保存位置，确认响应与快照均到位后才清除本地位置；失败回退，取消不提交，旧响应和旧快照不能覆盖较新版本。指针位移按网格缩放换算。

保持既有像素尺寸、层级、焦点和动画语义。主题 CSS 的导入顺序属于外观契约，不能仅为减少行数而合并重排。

## 验证与清理

行为重构先执行 `pnpm test` 建立基线，再补边界用例。纯逻辑直接导入模型模块；传输适配使用隔离浏览器替身；服务端文件和 HTTP 测试使用临时目录，协作测试覆盖真实 WebSocket 与重启恢复。

提交前执行 `pnpm verify` 和 `pnpm typecheck`。前者包含生产构建、格式与 lint、浮层和图标审计、完整测试；后者显式检查所有包。测试通过不能替代浏览器视觉验收，涉及布局的大改应另行检查桌面、移动端和键盘交互。

删除文件前检查静态引用、包 exports、配置、脚本和来源记录。没有确认无用的代码不删除。许可证、字体来源和旧格式迁移具有独立用途，不按引用数量判断冗余。示例只保存在本地 `data/` 房间文件中，不进入源码或构建产物；新房间保持空白。重复产品介绍合并到根 README，产品范围只维护一份。

## 交互性能边界

选择与输入变化不能重建规则模型：DOM 单元格展示缓存随快照、计算值或权限变化失效，容量有限；GPU 缓存按实际单元格输入失效，每帧淘汰不可见格。空公式高亮保持稳定引用，避免普通文字输入触发背景重绘。拖选和填充共用逐帧调度，松手同步提交最后落点；不要改成丢失最终位置的定时防抖。

编辑器进入动画仅使用一次性 CSS 淡入，不参与持续编辑路径。性能回归测试验证缓存命中、权限 / 数据失效、空间上限、密集指针事件合并和最终选区，不以本机毫秒数作为通过条件。

## 后续治理顺序

当前仍有大型表格页面、工具栏、面板和工作簿 API。继续治理时优先拆分独立状态及生命周期，再拆分业务用例和路由；每次保持协议不变并增加对应回归用例。避免全量目录搬迁、无验证的死代码删除和以文件行数为目标的拆分。

## 云文档模块

`@folio/ui/doc` 按需加载文档编辑器，避免表格入口加载 Tiptap。正文位于 Y.XmlFragment `document-body`，标题使用 Y.Text `document-title`，讨论位于 `document-comments`；编辑、撤销与远程光标由 Tiptap 的 Yjs 插件维护。文档会话的网络与 IndexedDB 生命周期在页面卸载时统一结束。离线缓存按访客和 room 隔离，未同步草稿不能参与自动淘汰；服务器确认落盘后才能显示已保存。

`packages/sdk/src/documents/api.ts` 负责文档协议、初始化和版本检查点，复用 room store 的持久化路径。内部内容键 `doc.{room}` 与历史键 `doc-history.{room}` 不与表格 room 混用。检查点仅复制标题和正文，保留富文本属性，不递归复制版本；恢复前自动备份，通过既有广播通知所有文档客户端。

文件转换调用 Jiange SDK 的纯 HTML / Markdown / DOCX 接口，避免为转换临时构造协作文档。编辑器的任务和内嵌图片属性通过 `doc-format-blocks.ts` 适配；格式损失向用户提示。所有 JSON 请求仍经 `lib/http.ts`。新增文档菜单和弹窗纳入浮层与图标审计。

`pages/doc/diagram/` 提供思维导图与流程图。`diagram` 节点包含独立的 `diagramTopic` 子节点，主题文字进入 Yjs 文本，属性逐主题更新；不把整张图覆盖成一个 JSON 属性。`diagram-document.ts` 通过编辑器事务修改主题、分支与层级，保护根节点与循环关系；并发删除父主题后存活的子主题可在根下重新显示，避免隐藏仍有效的协作内容。版本检查点复制整个文档 fragment，天然包含图块及主题，不另建旁路存储。

布局与 SVG 输出在 `diagram-model.ts`，视图和交互在 `diagram-block.tsx`，HTML / Markdown / Word 图块适配在 `diagram-format.ts`，XMind 转换在 `diagram-io.ts`。SVG 是经过审计的数据图形，动作图标继续使用公共 Solar 入口。Word 的 PNG 栅格化仅用于文件导出，编辑画布使用 SVG 与 DOM。

## 工作台导航与文档交互

`@folio/ui/workbench` 提供共同侧栏与 `DriveBrowser` 文件管理器；`apps/web/src/workspace.tsx` 通过目录客户端读取同一服务的共享目录，以服务端 ID 定位文档、表格与文件夹。搜索、收藏、最近访问、回收站、移动与目录面包屑不依赖浏览器历史索引。页面采用普通路径，Vite 与内置静态服务均提供 SPA 回退；旧链接解析后替换为规范地址。正文和保存状态由各自会话维护，首页不初始化工作簿。

`doc-outline.tsx` 监听正文自身滚动与尺寸变化，根据现存标题位置更新阅读状态；点击章节只滚动正文，不设置编辑选区。目录连续路径由 `doc-outline-path.ts` 按标题层级计算，圆角弯折与累计弧长共用同一模型；Motion 只动画累计距离，圆点沿曲线行进，已读轨迹同步绘制，不逐帧更新 React 状态。悬停仅预览位置，不改变正文阅读定位；减少动态效果时直接定位。`diagram-templates.ts` 处理模板与缩进大纲解析；大纲应用对已有主题逐节点更新并保留 ID，新增与删除进入单个编辑事务。备注、优先级和完成标记保存在主题属性中，随正文版本和 HTML / Markdown 可编辑数据一起保留。

`@folio/components/segmented-control` 统一紧凑分类切换，按使用场景区分过滤按钮和 tabs 语义；每个实例隔离 Motion 布局动画，保留面板 ID、键盘焦点和禁用项约束。`animated-icon.tsx` 只监听最近的交互控件，不替换 Solar 路径。Doc 文字与 Sheet 单元格使用本地图标的语义分段；悬停和键盘焦点共同决定动画生命周期，移开从当前姿态平滑归位，快速重入中断旧动画并继续，卸载或减少动态效果时立即复位。动画只更新 Motion 值，不逐帧更新 React 状态，也不在后台循环。

`SidebarVisibilityContext` 将侧栏可见状态传给共享 ResourceHeader：本人头像的显隐与 Motion 生命周期在 Header 内处理，Doc 与 Sheet 只提供各自身份与操作。新建菜单集中于 workbench/new-resource-menu.tsx，沿用公共 MenuPortal、样式与键盘导航。开发服务的 transformIndexHtml 与生产静态服务按请求参数在 head 输出对应 PNG favicon，Workspace 在类型变化时更新链接；PNG 由对应本地 SVG 渲染。

## 资源所有权与全局回收站

`packages/sdk/src/resources/api.ts` 在私有 `.resources.json` 原子保存目录、所有者凭证哈希、收藏、访问时间与删除批次；内容继续使用原 Yjs 二进制格式。公开 ID 与历史内部存储键通过适配器映射，历史文件按元数据自动发现，目录响应不包含内部键和私有凭证。创建时返回随机管理能力，由远程调用端保存；宿主使用独立、仅在进程内持有的管理能力整理整个空间。移动会检查目录环，删除文件夹先检查整个子树的管理能力，再整体软删除。恢复保留原结构，父目录仍被删除时禁止单独恢复子项。`resources/content.ts` 缓存冷文档元数据，避免列出目录时把所有文件加载成活跃协同会话。

全局删除为可恢复的移至回收站，保留正文与版本；读取、写入、公开 API、Doc WebSocket、Sheet presence 和旧 /sync 都检查删除状态。删除确认落盘后关闭在线连接，客户端显示已删除状态并停止重连；恢复只能由所有者执行。浏览器本地缓存不作为访问授权依据，但已下载副本无法远程销毁。

模板数据分别归属 workbook-templates.ts 和 doc-templates.ts，公共选择器不依赖任何编辑器。表格预览使用同一份数据与公式引擎，Doc 预览读取模板节点结构；应用前检查实时空白状态，不把示例内容写入默认新房间。

Doc 评论与版本历史复用 Drawer，Presence 宿主持续挂载以保留退出内容；固定统一宽度，提供遮罩、Esc、焦点恢复与减少动态效果支持。版本请求期间显示共享加载态，失败保留重试，不把加载或失败显示为空列表。

## 基础组件包

`@folio/components` 是无业务依赖的公共组件包，`@folio/ui` 和 `apps/web` 通过显式 exports 使用，禁止跨包深引 `src/`。组件包不依赖 core、UI 页面、工作台、HTTP 或编辑器 SDK。文件用 kebab-case、组件用 PascalCase，公共属性类型用组件名 Props。Drawer、IconButton、ConfirmDialogHost 替代含实现或场景后缀的旧名；旧 UI 公共 dialogs / view-state 入口集中在 public-components.ts 保持兼容。完整清单及使用示例见 [组件包](../packages/components/README.md)。

组件静态样式以 Tailwind 为主；公共 tokens 与浮层角色规则归 components，编辑器工具栏及打印 / 网格规则归 ui。SegmentedControl、AnimatedIcon 的静态布局已转为 Tailwind，既有 ui-segmented 标记保留给工作台局部覆盖。base.css 的 @source 显式注册组件源码，ui 样式按原顺序组合 base / fonts / 页面规则 / theme，避免工作区扫描丢失样式。

侧栏底部 `workbench/user-menu.tsx` 负责用户区和更多菜单，回收站入口集中在这里；复用公共 MenuPortal、菜单尺寸与键盘导航，支持外部点击、Esc、焦点恢复，并在侧栏收起时关闭。资源所有权与回收站恢复逻辑仍在工作台和应用层。

侧栏开关置于 Workbench 根层，避免被侧栏的 inert 或内容区 overflow 裁切，按展开状态同步移动到侧栏内侧或内容区左上角；移动端关闭入口保留在焦点约束内。用户菜单通过公共 MenuSurface 的 side / align 与实时锚点边界定位，依据最终内容尺寸计算，不按固定宽度估计弹层位置。

## 服务包发行边界

`@folio/sdk` 对外只导出启动 API、服务实例类型与客户端，不导出 Express、Y.Doc 或内部房间存储。host 默认 0.0.0.0 允许局域网访问，port 默认固定 3001，dataDir 默认宿主工作目录下的 collab-data；独立应用在入口显式覆盖原有默认值。一个数据目录只由一个服务实例写入。

服务包 build 依赖 Web 生产构建，将静态资源复制到包内 web/；服务源码不导入 UI。内部 core / client 与 SDK 在打包时合并，发布依赖不含私有 workspace 包。安装产物只包含编译代码、类型、编辑页面和许可。verify:package 在仓库外安装真实 tarball，检查 ESM / CommonJS、CLI、HTTP、WebSocket 与持久化；该检查独立于普通测试，需要 pnpm 缓存或 registry 访问。Electron 的真实安装包需由宿主另行验证。
