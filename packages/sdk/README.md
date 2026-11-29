# @folio/sdk

可嵌入 Node.js / Electron 的 Folio 服务，包含电子表格、云文档、协同协议、持久化、编辑界面和数据客户端。导入包不会启动服务、写文件或注册进程退出钩子。

## 安装与启动

当前尚未发布到 npm。在本仓库构建可安装的压缩包：

```sh
pnpm --filter @folio/sdk pack --out ./artifacts/sdk-0.1.0.tgz
```

在宿主项目安装生成的 `sdk-0.1.0.tgz`，无需复制仓库、安装 Vite 或另起前端服务：

```sh
pnpm add /path/to/sdk-0.1.0.tgz
pnpm exec collab-service --data-dir ./my-data --port 3001
```

本机打开 <http://127.0.0.1:3001/>；局域网其他设备使用 `http://服务器IP:3001/`。CLI 支持 `--host`、`--port`、`--data-dir`、`--no-web`、`--web-dir`、`--help`，收到 SIGINT / SIGTERM 后关闭服务。

## 程序调用

```ts
import { startServer } from "@folio/sdk";

const server = await startServer({
  dataDir: "./my-data",
  host: "0.0.0.0",
  port: 3001,
});

console.log(server.baseUrl); // http://127.0.0.1:3001
console.log(server.lanUrls); // 局域网地址，如 http://192.168.1.10:3001
// 所有连接同一服务的人都能在首页看到统一目录，无需输入房间号。
const folder = await server.drive.create({ kind: "folder", name: "业务数据" });
const file = await server.drive.create({ kind: "sheet", name: "商品清单", parentId: folder.id });
console.log(`${server.baseUrl}/sheets/${file.id}`);
const client = await server.drive.openWorkbook(file.id);
const workbook = await client.getWorkbook();
const page = await client.listRecords(workbook.sheets[0].id);
console.log(page.records);
const directory = await server.drive.list({ recursive: true });
console.log(directory.items);

// 宿主程序退出或停止使用时调用；同时关闭 HTTP 和协同连接。
await server.stop();
```

`server.drive` 管理共享目录：`list`、`get`、`create`、`rename`、`move`、`setStarred`、`recordVisit`、`trash`、`restore`。`create` 返回服务端生成的文档 ID；`openWorkbook(id)` 返回表格数据客户端，`server.createClient(id)` 也可直接绑定已存在的表格 ID。文档标题可以修改，ID 不变。

页面入口使用普通路径：`/`、`/folders/:id`、`/docs/:id`、`/sheets/:id`、`/favorites`、`/recent`、`/trash`，支持直接访问和刷新。原有 query/hash 链接打开后转换为普通路径，旧数据文件自动出现在共享目录。

同样支持 `const { startServer } = require("@folio/sdk")`。远程程序使用 `createDriveClient({ baseUrl, userId, name, ownerKeys })` 查找和创建内容，再调用 `drive.openWorkbook(id)`；`ownerKeys` 是可选的可变凭证存储，创建后需由调用方持久化才能在重启后继续管理自己的文件。只读写已知表格也可使用 `createClient({ baseUrl, documentId })`。旧 `room` 参数仅用于兼容已有程序。记录 API 见 [API v1 说明](../../docs/public-api-v1.md)。

共享目录及内容保存在 `dataDir`；收藏与最近访问按访客 ID 存在服务端。所有连接者可查看和协同编辑共享内容。移动、删除、恢复需要创建者的管理凭证，文件夹包含他人创建的内容时会整体拒绝删除；宿主进程的 `server.drive` 自带管理能力，可整理历史文档和整个空间。管理凭证不会出现在目录响应或分享 URL 中，勿把宿主客户端传给网页。回收站支持恢复原有文件夹结构。这里的访客身份和管理凭证不等同于账号权限系统。

| 配置          | 默认值                                  | 作用                                                   |
| ------------- | --------------------------------------- | ------------------------------------------------------ |
| `dataDir`     | `resolve(process.cwd(), "collab-data")` | 数据目录；不存在时自动创建。不是单个数据库文件         |
| `host`        | `0.0.0.0`                               | 默认允许局域网连接；`127.0.0.1` 限制为本机             |
| `port`        | `3001`                                  | 固定端口；`0` 自动分配可用端口，实际值见 `server.port` |
| `serveEditor` | `true`                                  | 提供内置编辑页面；`false` 只提供 HTTP API 与协同协议   |
| `editorDir`   | 包内 `web/`                             | 替换内置页面的静态资源目录，必须含 `index.html`        |

相对目录按启动时的工作目录解析。启动前检查配置和页面目录；端口占用会抛出 `EADDRINUSE`，不会静默换端口。`server.baseUrl` 返回可在本机访问的地址；监听 `0.0.0.0` / `::` 时仍返回本机回环地址，其他设备使用 `server.lanUrls` 中的地址或服务器实际 IP。

浏览器的访客身份、创建者凭证和离线缓存按来源隔离。需要保留它们时应使用固定 host / port；随机端口适合由程序管理资源入口的临时实例。共享目录不依赖浏览器本地索引。表格和文档内容始终由 `dataDir` 持久化，不随端口变化丢失。

## Electron 示例

在主进程启动服务，页面通过 HTTP 加载，业务读写留在主进程或受控 IPC 中：

```ts
import { app, BrowserWindow } from "electron";
import { join } from "node:path";
import { startServer } from "@folio/sdk";

await app.whenReady();
const server = await startServer({
  dataDir: join(app.getPath("userData"), "workspace"),
  port: 3001,
});

let stopping = false;
app.on("before-quit", (event) => {
  if (stopping) return;
  event.preventDefault();
  stopping = true;
  void server
    .stop()
    .catch(console.error)
    .finally(() => app.quit());
});

const window = new BrowserWindow({
  webPreferences: { nodeIntegration: false, contextIsolation: true },
});
await window.loadURL(`${server.baseUrl}/`);
```

Electron 的 `userData` 用于应用配置与数据，参见 [官方 app 文档](https://www.electronjs.org/docs/latest/api/app#appgetpathname)。宿主负责单实例管理、启动错误处理和退出清理；一个数据目录只交给一个服务实例写入。Electron 打包器需要保留此包的 `web/` 资源；若宿主把服务代码重新打进另一个 bundle，应把 `web/` 一起复制到安装资源目录，并显式传入 `editorDir`。数据目录应位于可写用户目录，不能放在安装目录或 ASAR 内。

## 范围与发布

当前内容存储仍是 Yjs 文件，目录元数据存于私有 `.resources.json`，沿用原有格式。用户可以在页面中维护数据，程序通过记录 API 读取或写回；它不提供 SQL、索引、外键或跨表事务。云文档使用独立的文档 API / WebSocket，记录客户端目前面向电子表格。

包沿用现有访客链接协作模式，没有真实账号鉴权。`host` 不是权限配置，`userId` 也不是身份凭证；跨机器使用需要连接同一个服务，并由部署方处理可信访问。身份认证、业务权限、备份策略和变更订阅应在有明确需求时增加，不提供无实际作用的占位配置。

构建时打包内部 core / client 和 SDK 代码，复制 Web 生产资源；安装产物不依赖私有的 `@folio/*` 包、源码目录或开发工具。ESM / CommonJS 均提供类型声明。Node.js 最低版本为 22.18.0；Electron 应使用满足该 Node 版本的运行环境。本仓库验证的是 Node 中的安装产物，尚未验证真实 Electron 安装包。

本包保留 Jiange 相关来源及许可，见 `LICENSE`、`THIRD_PARTY_LICENSE.txt` 与内置页面的 `licenses/`。包含应用 UI 的发行物沿用原许可，重新封装 npm 包不改变许可条件。

```sh
pnpm exec vp run @folio/sdk#build
pnpm exec vp run @folio/sdk#verify:package
```

第二条命令在临时目录安装真实 tarball，验证 ESM、CommonJS、CLI、内置页面、API、持久化和关闭行为；优先使用 pnpm 缓存，依赖缺失时访问 registry，不发布包。
