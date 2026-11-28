# Folio

基于 TypeScript、React、Vite+ 和 pnpm workspace 的协作工作台。当前提供电子表格：公式、格式、图表、XLSX 导入导出、版本历史、离线队列与多人协作。界面使用中文。

目前面向本地和可信网络：房间链接即编辑入口，没有真实账号与企业访问控制；数据存放在本地文件。AI、企业权限等尚未接入的接口会明确报错。

## 快速开始

需要 Node.js 22.18+ 或 24.11+、Vite+ CLI 0.3.0、pnpm 11.8.0。类型检查使用稳定版 TypeScript 7.0.2；`typescript7` 提供原生 `tsc`，`typescript` 别名指向官方 TypeScript 6 兼容包，仅供构建与 AST 工具调用编译器 API。

```sh
vp install
pnpm dev
```

访问 <http://localhost:5173>，使用「分享」复制房间链接。开发服务器将 HTTP 和 WebSocket 代理到 3001；局域网访问使用本机 IP。

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm verify
```

`verify` 执行构建、检查、图标和浮层审计、测试。构建后运行 `pnpm start`，访问 <http://localhost:3001>。`DATA_DIR` 覆盖数据目录，`PORT` 覆盖端口；默认数据目录始终为仓库根目录的 `data/`。

## 目录与职责

| 目录                           | 职责                                         |
| ------------------------------ | -------------------------------------------- |
| `apps/web/src/`                | 浏览器启动、访客会话、房间网络适配           |
| `apps/server/src/`             | Express / WebSocket 服务、工作簿接口与持久化 |
| `packages/core/src/`           | 无 React 依赖的共享领域逻辑与表格协议类型    |
| `packages/ui/src/components/`  | 跨功能组件、控件、对话框                     |
| `packages/ui/src/pages/sheet/` | 表格界面、纯计算模型与功能面板               |
| `packages/ui/src/lib/`         | 浏览器 API、离线存储与同步                   |
| `packages/client/src/`         | 零运行时依赖的外部 API v1 客户端             |
| `tests/`                       | 领域边界、接口兼容与集成回归测试             |
| `scripts/`                     | 图标 / 浮层审计工具                          |
| `docs/`                        | 架构规范、设计约定和接口说明                 |

内部依赖使用 `workspace:*`。新增功能先进入所属模块，只有形成独立职责和稳定接口后才拆包。

## 开发文档

- [架构边界与维护规范](docs/architecture.md)：模块职责、依赖方向、兼容要求、测试策略。
- [UI 设计规范](DESIGN.md)、[图标规范](docs/icons.md)、[浮层规范](docs/ui-surfaces.md)。
- [对外 API v1 与客户端](docs/public-api-v1.md)。
- [服务端说明](apps/server/README.md)、[UI 包说明](packages/ui/README.md)、[Core 包说明](packages/core/README.md)。

样式从 `@folio/ui/styles.css` 统一导入；布局与静态样式优先使用 Tailwind，按钮和输入框复用 `control-styles.ts`。运行时计算的网格尺寸、坐标、颜色继续使用动态样式。

## 数据与兼容

原版 UI 协议由 `workspace/api.ts` 适配。旧格式房间首次打开时转换为快照，保留原数据；单元格写入检查版本，避免旧值静默覆盖。行列结构操作同步更新公式及图表引用，无法解析的公式拒绝修改；删除行列前自动保存历史版本。XLSX 导入替换工作簿，操作前会确认。复杂 Excel 互操作和离线合并仍存在未覆盖边界。服务端重启后刷新页面恢复实时连接。

`data/`、构建产物和缓存不提交。新房间初始化为空白工作簿。示例仅作为本地房间数据保存在 `data/examples.bin`，开发时访问 <http://localhost:5173/?room=examples>，生产服务访问 <http://localhost:3001/?room=examples>。该文件不入 Git，部署到其他机器时需自行复制；已有房间不会被重新初始化。

## 来源与许可

UI 与 SDK 来源于 [Jiange](https://github.com/ZSeven-W/jiange)，Copyright (c) 2026 ZSeven-W，移植提交 `5a25ef5d0cc5cfc72a0ac628f2199968b6c8e94c`。许可保留在 [UI LICENSE](packages/ui/LICENSE) 和 [第三方许可](THIRD_PARTY_LICENSE.txt)。应用 UI 个人和非商业使用免费，商业使用需取得原作者授权；SDK 的免费商用条款不自动覆盖 UI。

`packages/ui/SOURCE.json` 保留上游提交和原始集成文件基线，用于来源追溯；当前代码已独立定制。更新上游时逐项审阅并合并差异，避免覆盖本地实现。
