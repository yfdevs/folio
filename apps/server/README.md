# @folio/server

单进程 HTTP / WebSocket 服务，使用 Express 5、Node HTTP、ws 和 Yjs。源码按协议、协作基础设施和工作簿业务分组；`index.ts` 仅处理启动环境与端口监听，`server.ts` 组合应用，导入工厂不会启动监听。

## 目录

```text
src/
  index.ts                   进程入口、环境与退出信号
  app.ts                     Express 应用、中间件与路由挂载
  server.ts                  HTTP / WebSocket 组合、资源关闭
  routes/workspace.ts        工作簿协议路由
  middleware/errors.ts       统一 HTTP 异常边界
  workspace/
    api.ts                   工作簿 API 路由与组合
    cells.ts                 单元格提交、冲突、回执与编辑历史
    public-api.ts            API v1 协议适配
    snapshot.ts              空白初始化、旧格式迁移
    axis-transform.ts        行列变换与引用更新
    metadata.ts              文档元数据
    identity.ts / types.ts   房间校验与内部类型
  collaboration/
    rooms.ts                 Yjs 文档与本地持久化
    sync.ts                  旧 /sync 协议
    workspace-presence.ts    工作簿光标、在线成员与版本通知
  http/
    static.ts                前端资源与 SPA 回退
    workspace.ts             JSON 响应、请求体与接口错误
```

`createApp()` 负责 Express HTTP 应用，路由层挂载 UI 与 API v1 共用的协议适配器；原始请求体由适配器按 8 MiB 上限读取，避免中间件重复消费请求流。

`createWorkspaceServer()` 不直接启动监听，便于临时目录、随机端口测试；`close()` 清理 HTTP、两类 WebSocket 和房间文档，可重复调用。

## 数据

房间文档存储在 `DATA_DIR` 指定目录，默认使用仓库根目录 `data/`。更新先写临时文件，再原子替换房间 `.bin` 文件，完成后广播。新房间初始化为空白工作簿；示例属于本地数据，不参与编译或默认初始化。已有快照直接读取，旧格式通过兼容转换读取。

房间文件采用 Yjs 二进制更新格式，不能用普通 JSON 替代。本机示例使用独立的 `sample-*-v2` 房间，表格文件为 `sample-*-v2.bin`，文档文件为 `doc.sample-*-v2.bin`；示例清单与打开方式统一维护在根 [README](../../README.md#数据与兼容)。这些文件可以通过 UI / API 编辑后由服务端持久化。

## 开发与验证

根目录运行 `pnpm dev` 同时启动前后端；`pnpm verify` 执行构建、检查和测试。构建后 `pnpm start` 同时提供前端资源与 API。`PORT` 默认为 3001。

接口重构必须保留 URL、请求头、WebSocket 消息、版本检查与幂等回执语义。测试使用临时数据目录，不能依赖或修改本地 `data/`。完整约定见 [架构规范](../../docs/architecture.md)。

## 云文档协议

`documents/api.ts` 负责云文档协议。`GET /api/documents/{room}` 返回文档元信息，`/api/documents/{room}/ws` 传输 Yjs 二进制更新，并以 `saved` 确认落盘，JSON 消息传输在线成员和 awareness。文档内部存储键为 `doc.{room}`，历史为 `doc-history.{room}`；带点号的内部键与旧 room 协议分离。新文档仅初始化空白段落。

`GET /api/documents/{room}/versions` 列出最多 30 个版本，`POST` 接受 `{ name }` 创建版本；`POST /api/documents/{room}/versions/{versionId}/restore` 恢复标题和正文，操作前自动备份当前内容，并向在线编辑器广播。历史文件单独保存，避免版本快照递归包含自身。评论独立保留。此协议与现有表格一样仅面向可信网络，没有账号鉴权。
