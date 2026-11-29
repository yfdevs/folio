# Folio

基于 TypeScript、React、Vite+ 和 pnpm workspace 的协作工作台。当前提供电子表格和云文档，界面使用中文。电子表格支持公式、格式、图表、XLSX 导入导出、版本历史与多人协作；云文档支持富文本、标题目录、任务列表、表格、图片、评论、版本恢复、格式导入导出与离线协作。

目前面向本地和可信网络：房间链接即编辑入口，没有真实账号与企业访问控制；数据存放在本地文件。AI、企业权限等尚未接入的接口会明确报错。

## 快速开始

需要 Node.js 22.18+ 或 24.11+、Vite+ CLI 0.3.0、pnpm 11.8.0。类型检查使用稳定版 TypeScript 7.0.2；`typescript7` 提供原生 `tsc`，`typescript` 别名指向官方 TypeScript 6 兼容包，仅供构建与 AST 工具调用编译器 API。

```sh
vp install
pnpm dev
```

访问 <http://localhost:5173> 进入共享空间。连接同一服务的用户可查看统一目录，新建云文档、电子表格和文件夹，支持搜索、类型筛选、移动、收藏、最近访问与回收站。标题与编辑器同步，创建者可移动、删除和恢复内容。普通路径 `/docs/:id`、`/sheets/:id`、`/folders/:id` 支持直接访问与刷新，分享无需填写房间号。旧 query/hash 链接保留兼容。开发服务器将 HTTP 和 WebSocket 代理到 3001；局域网访问使用本机 IP。

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm verify
```

`verify` 执行构建、检查、图标和浮层审计、测试。构建后运行 `pnpm start`，访问 <http://localhost:3001>。`DATA_DIR` 覆盖数据目录，`PORT` 覆盖端口；默认数据目录始终为仓库根目录的 `data/`。

## 目录与职责

| 目录                           | 职责                                            |
| ------------------------------ | ----------------------------------------------- |
| `apps/web/src/`                | 浏览器启动、访客会话、房间网络适配              |
| `apps/server/src/`             | 独立服务启动入口与环境变量适配                  |
| `packages/sdk/src/`            | 可安装的协同服务、持久化与 HTTP / WebSocket API |
| `packages/core/src/`           | 无 React 依赖的共享领域逻辑与表格协议类型       |
| `packages/ui/src/components/`  | 跨功能组件、控件、对话框                        |
| `packages/ui/src/pages/sheet/` | 表格界面、纯计算模型与功能面板                  |
| `packages/ui/src/lib/`         | 浏览器 API、离线存储与同步                      |
| `packages/client/src/`         | 零运行时依赖的外部 API v1 客户端                |
| `tests/`                       | 领域边界、接口兼容与集成回归测试                |
| `scripts/`                     | 图标 / 浮层审计工具                             |
| `docs/`                        | 架构规范、设计约定和接口说明                    |

内部依赖使用 `workspace:*`。新增功能先进入所属模块，只有形成独立职责和稳定接口后才拆包。

## 开发文档

- [架构边界与维护规范](docs/architecture.md)：模块职责、依赖方向、兼容要求、测试策略。
- [UI 设计规范](DESIGN.md)、[图标规范](docs/icons.md)、[浮层规范](docs/ui-surfaces.md)。
- [对外 API v1 与客户端](docs/public-api-v1.md)。
- [嵌入 Node.js / Electron 的服务包](packages/sdk/README.md)：安装、配置、启动与关闭。
- [服务端说明](apps/server/README.md)、[UI 包说明](packages/ui/README.md)、[Core 包说明](packages/core/README.md)。

样式从 `@folio/ui/styles.css` 统一导入；布局与静态样式优先使用 Tailwind，按钮和输入框复用 `@folio/components/styles`。运行时计算的网格尺寸、坐标、颜色继续使用动态样式。

## 数据与兼容

云文档使用 Tiptap 与 Yjs 合并正文和标题，网络恢复后自动重连；快照存放在 `data/doc.{room}.bin`，最近 30 个手动版本独立存放在 `data/doc-history.{room}.bin`，恢复前自动备份。浏览器 IndexedDB 按访客 ID 和 room 保存离线草稿，优先清理已同步缓存，未同步草稿不参与自动淘汰；缓存不可用时联网编辑仍可使用。

文档工具栏与 `/思维导图`、`/mindmap`、`/流程图` 支持插入可编辑图块。主题支持双击编辑、Tab 子主题、Enter 同级主题、Shift+Tab 提升层级、折叠、颜色、移动到其他分支、拖动位置、自动整理、缩放和全屏；流程图还支持节点形状与附加连线。每个主题独立同步，随正文保存、撤销和版本恢复。图块最多支持 1000 个主题、32 层，可导入 XMind、导出 SVG / XMind / Markdown 大纲；XMind 只保存层级，流程图附加连线不保留。

整篇 HTML 导出保留导图预览及可编辑数据；整篇 Markdown 使用 `folio-diagram` 数据块保留结构，重新导入 Folio 可继续编辑。Word 导出将导图转为静态图片，无法生成图片时明确提示并降级为文字大纲。打印使用完整的静态 SVG 预览，不受当前画布缩放或平移影响。文档布局参考 Jiange 与飞书，图块交互借鉴语雀的文档内编辑方式。

文档支持 Markdown、HTML、TXT 与 DOCX 导入导出，以及浏览器打印 / 保存 PDF。导入会确认替换正文，复杂 Word 排版可能降级；Word 导出支持嵌入 PNG/JPEG/GIF，WebP 和外链图片等不支持项会提示。评论为带引用文字的文档讨论，版本恢复保留当前评论。最近文档仅记录在当前浏览器；此版本继续采用访客链接协作，尚未实施账号与私有文档权限整改。

原版 UI 协议由 `workspace/api.ts` 适配。旧格式房间首次打开时转换为快照，保留原数据；单元格写入检查版本，避免旧值静默覆盖。行列结构操作同步更新公式及图表引用，无法解析的公式拒绝修改；删除行列前自动保存历史版本。XLSX 导入替换工作簿，操作前会确认。复杂 Excel 互操作和离线合并仍存在未覆盖边界。服务端重启后刷新页面恢复实时连接。

`data/`、构建产物和缓存不提交。新房间初始化为空白工作簿。本机提供 12 份独立示例：6 份电子表格（咖啡经营、旅行分摊、杂货库存、产品迭代、阅读学习、书市活动，共 18 张工作表）与 6 份云文档（摄影展策划、骑行研究、CSV 技术方案、写作练习、周末手账、社区共创纪要），包含公式、图表、表格、任务、代码和可编辑导图。已有数据文件自动加入服务端共享目录；也可直接打开 [经营分析表格](http://localhost:5173/sheets/sample-coffee-v2) 或 [摄影展策划文档](http://localhost:5173/docs/sample-exhibition-v2)。

示例文件位于 `data/sample-*-v2.bin` 和 `data/doc.sample-*-v2.bin`。本机的 `data/generate-examples.mjs` 可重新生成缺失示例，不覆盖已有房间；旧 `data/import-examples.html` 仅用于兼容以前的浏览器索引；共享目录会自动发现示例文件，无需再导入索引。示例与生成器属于本地数据，不进入源码或构建产物；部署到其他机器时复制数据文件即可。

## 嵌入其他程序

`@folio/sdk` 将服务端、编辑界面和数据客户端封装为一个可安装包，支持 Node.js / Electron。调用 `await startServer({ dataDir, host, port })` 启动，使用返回的 `service.baseUrl` 打开编辑页、`service.lanUrls` 获取局域网地址、`service.drive.list()` 查找文档、`service.drive.openWorkbook(id)` 操作数据、`service.stop()` 关闭。默认监听 `0.0.0.0:3001`，允许局域网访问；传 `host: "127.0.0.1"` 可限制为本机。数据目录为宿主工作目录下的 `collab-data/`；Electron 应显式指定可写用户目录。独立应用仍使用仓库根目录 `data/` 与原有环境变量，数据格式保持兼容。包尚未发布到 npm，本地打包安装和完整配置见 [服务包说明](packages/sdk/README.md)。

## 来源与许可

云文档布局参考 Jiange 的 `design/screenshots/cloud-doc.png`；文档页面为 Folio 独立实现，富文本编辑采用 Tiptap，格式转换复用 Jiange `@zseven-w/doc-sdk`。

UI 与 SDK 来源于 [Jiange](https://github.com/ZSeven-W/jiange)，Copyright (c) 2026 ZSeven-W，移植提交 `5a25ef5d0cc5cfc72a0ac628f2199968b6c8e94c`。许可保留在 [UI LICENSE](packages/ui/LICENSE) 和 [第三方许可](THIRD_PARTY_LICENSE.txt)。应用 UI 个人和非商业使用免费，商业使用需取得原作者授权；SDK 的免费商用条款不自动覆盖 UI。

`packages/ui/SOURCE.json` 保留上游提交和原始集成文件基线，用于来源追溯；当前代码已独立定制。更新上游时逐项审阅并合并差异，避免覆盖本地实现。

通用控件统一由 [`@folio/components`](packages/components/README.md) 导出；文档、表格、资源工作台等业务界面由 `@folio/ui` 导出。新增前端包可直接依赖组件包，无需引入编辑器或工作簿引擎。
