# Folio

使用 Vite+ + pnpm workspace 管理的 TypeScript 协作工作台。当前已接入完整电子表格页面，架构可继续扩展文档、幻灯片和其他协作工具。

## 项目结构

```text
folio/
  apps/
    web/                   @folio/web：浏览器应用
    server/                @folio/server：TypeScript HTTP / WebSocket 服务
  packages/
    ui/                    @folio/ui：公共组件、样式和各工具界面
      src/components/      共享组件与对话框
      src/pages/sheet/     当前电子表格功能
    core/                  @folio/core：共享基础逻辑
      src/identity.ts      工作空间标识
      src/sheet/           表格模型与模板，通过 core/sheet 使用
    client/                @folio/client：外部项目使用的零依赖 API v1 客户端
  tests/                   跨包集成测试
  data/                    本地协作数据（不入 Git）
  vite.config.ts           全局检查、测试和任务编排
```

通用包不以 sheet 命名；未来可在 ui 和 core 下按功能增加模块。模块足够独立后再拆包，避免提前创建空壳包。所有内部依赖使用 workspace:*。

## 开发与验证

需要 Node.js 22.18+ 或 24.11+，本机 Vite+ CLI 0.3.0，pnpm 11.8.0。Vite+ 统一管理任务、前端构建、后端与共享包打包、检查和测试；pnpm 作为 Vite+ 的底层依赖管理器，使用项目外的全局 store。

在项目根目录运行：

```powershell
vp install
vp run dev
```

打开 http://localhost:5173 ，点击「分享」复制同一房间链接给其他浏览器。局域网访问需使用本机 IP 并开放 5173 端口。开发模式由前端代理 HTTP 和 WebSocket 到 3001。

```powershell
vp check
vp run typecheck
vp test run
vp run build
vp run verify
```

vp run build 会按包依赖执行类型检查，使用 vp pack 构建 core、ui、server，使用 vp build 构建 web，并利用 Vite+ 任务缓存。vp run verify 完成构建、检查和测试。不要只运行 vp dev 来启动整个工作台：它只启动默认的前端应用。

构建后运行 vp run start，由 Node 服务同时提供页面与同步，访问 http://localhost:3001 。数据默认保存在仓库根目录 data，与从哪个目录启动无关；DATA_DIR 可覆盖，PORT 可修改服务端口。

```powershell
vp run @folio/web#dev
vp run @folio/server#dev
vp run @folio/ui#build
vp run @folio/core#typecheck
```

pnpm dev、pnpm build 等快捷命令仍委托给同一套 Vite+ 任务，不使用额外的并行任务管理器。

## 原版 UI 与定制

界面直接使用 packages/ui/src/pages/sheet/sheet-page.tsx 及原版工具栏、网格、图表、迷你图、颜色菜单、冻结筛选、打印、分享和各侧边面板。此前自绘仿制界面已移除。可以直接在 packages/ui 下做产品定制；组件内部的 @/ 别名已改为相对导入，避免影响其他应用。

apps/web/src/main.tsx 只负责应用挂载和房间请求适配；apps/server/src/workspace-api.ts 实现原版接口协议，支持单元格写入、冲突检查、多人光标、评论、命名范围、手动版本保存与恢复。旧格式房间首次打开时会转换为原版 UI 的适配快照，保留原数据。

工具栏、菜单和公共选择器已经过 Tailwind CSS 定制：Radix 语义色、统一尺寸、明确的选中与焦点状态、键盘导航和窄屏浮层定位。应用只需导入 `@folio/ui/styles.css` 即包含主题。共享样式位于 `components/ui/control-styles.ts`，键盘行为位于 `components/ui/menu-keyboard.ts`。

来源提交和文件基线见 packages/ui/SOURCE.json。node scripts/sync-upstream.mjs --verify 校验集成基线；定制后差异会被报告。显式 --refresh --source <上游仓库目录> 会重新提取上游代码并覆盖这些文件，定制前后应自行提交版本。日常启动和构建不依赖参考仓库。

## 外部程序调用

优先使用 [对外 API v1 和独立客户端](docs/public-api-v1.md)：按房间路径访问，无需内部行列 ID，支持范围 / 二维数据、按表头记录 CRUD、分页、行列操作和版本恢复。零运行时依赖的 `@folio/client` 位于 `packages/client`，由 Vite+ 构建。

## 当前边界

这是原版 UI 加 TypeScript 适配后端，尚未接入完整后端服务、真实账号或企业访问控制，适合本地和可信网络。房间链接即编辑入口。数据写入本地文件，不是公共云服务；单元格通过版本检查防止旧值静默覆盖，并支持原版离线队列。服务端重启后刷新页面恢复实时连接。

AI、企业权限、云盘副本和跨文档引用等未接入的接口会明确报错。支持行列编号右键插删、清空、尺寸、冻结与分组；结构调整同步更新公式和图表等引用，无法解析的公式会拒绝修改。删除行列前自动保存历史版本。原版 XLSX 导入为工作簿替换，操作前会确认；复杂 Excel 互操作和离线合并边界尚未穷尽测试。

## 来源和许可

UI 与 SDK 来源：https://github.com/ZSeven-W/jiange ，Copyright (c) 2026 ZSeven-W。移植提交为 5a25ef5d0cc5cfc72a0ac628f2199968b6c8e94c。许可证保存在 packages/ui/LICENSE 与 THIRD_PARTY_LICENSE.txt。

应用 UI 的个人和非商业使用免费，商业使用需向原作者取得授权；SDK 的免费商用条款不自动覆盖应用 UI。重命名内部包不会改变该许可，需保留原作者声明。

图标统一使用 Solar Linear，公共入口和全量检索规则见 [图标规范](docs/icons.md)。运行 `node scripts/audit-icons.mjs` 可检查是否混入其他图标。
