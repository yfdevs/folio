# @folio/server

仓库独立应用的启动入口。实际 HTTP / WebSocket、持久化和资源管理统一由 [`@folio/sdk`](../../packages/sdk/README.md) 提供，避免独立应用与嵌入式版本产生两套服务实现。

`src/index.ts` 负责环境变量、启动日志及 SIGINT / SIGTERM 清理；`vite.config.ts` 构建独立入口。开发时由 Vite 提供页面，已有 Web 构建时也可直接提供静态资源。

| 环境变量   | 默认值             | 用途                         |
| ---------- | ------------------ | ---------------------------- |
| `DATA_DIR` | 仓库根目录 `data/` | 房间数据目录                 |
| `PORT`     | `3001`             | 监听端口                     |
| `HOST`     | `0.0.0.0`          | 保留独立应用的局域网访问行为 |

独立应用与服务包默认都允许局域网访问；独立应用默认写入仓库 `data/`，包默认写入宿主工作目录的 `collab-data/`。持久化格式和房间键保持兼容；数据和示例统一见根 [README](../../README.md#数据与兼容)。

```sh
pnpm dev
pnpm verify
pnpm typecheck
pnpm build
pnpm start
```

外部程序应安装服务包并调用 `startServer()`，不要直接导入本应用的源码或进程入口。服务实现位于 `packages/sdk/src/`，按 `workspace/`、`documents/`、`resources/`、`collaboration/`、`http/`、`routes/`、`middleware/` 分组，职责约定见 [架构规范](../../docs/architecture.md)。
