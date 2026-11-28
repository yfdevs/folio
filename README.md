# 同格 · Excel 多人协作

独立 TypeScript 项目：React + Vite 前端、Node.js WebSocket 服务、Yjs CRDT、IndexedDB 离线缓存、Jiange 表格 SDK。参考仓库保留在相邻的 `../jiange-collab`，本项目不依赖该目录。

## 启动

需要 Node.js 22 或更新版本。

```powershell
npm install
npm run dev
```

访问 http://localhost:5173 。点击「邀请协作」复制链接，让其他浏览器打开同一链接。局域网协作需将链接里的 localhost 换成本机局域网 IP，并允许 5173 端口；WebSocket 由 Vite 代理，不需要额外开放 3001。

```powershell
npm test
npm run build
npm start
```

构建后由一个 Node 服务提供页面和同步，访问 http://localhost:3001 。`PORT` 设置端口，`DATA_DIR` 设置数据目录，默认 `./data`。房间内容保存在 `.bin` 文件，备份此目录即可备份数据。更换运行目录时应指定绝对 DATA_DIR。

## 功能

- 同房间多人编辑、在线成员、选中位置提示；改名字点击自己的头像。
- 单元格双击编辑、公式栏、方向键、Enter、Tab、Delete，Excel 多行多列粘贴。
- Jiange 公式计算，例如 `=SUM(E2:E5)`；基础文字样式、填充色、数字格式。
- 新建工作表、双击重命名、文档重命名、查找内容、自己的操作撤销重做。
- `.xlsx` / `.csv` 导入为新工作表，Excel/CSV 导出。
- IndexedDB 保留本机编辑，断线自动重连合并；服务端每次变更同步落盘。

## 当前边界

这是可运行的协作原型，没有账号、访问控制、审计和生产监控。知道房间链接的人可以编辑，请用于可信网络。单进程文件存储，最多同时加载 100 个房间；暂未支持集群部署。行列交互上限为 1000 行、100 列，不面向百万行数据。离线缓存需要在此浏览器已经打开过房间；首次加载应用仍需网络。

同一单元格并发编辑采用 Y.Map 确定性冲突合并，所有客户端最终显示一致；不会保留两段文本。格式和内容作为同一单元格值同步，同时更改可能互相覆盖。导入只映射内容、公式及基础样式，不保留合并区域、图表、批注等高级特性。工作表导入尺寸仅对当前浏览器展开；其他客户端可通过「增加 50 行」查看更多行，列视口后续可扩展。

## 参考项目结论

[Jiange](https://github.com/ZSeven-W/jiange) 是完整办公套件，包含 React/TypeScript 前端、自研表格与协同 SDK、Go 后端。全套直接启动需要更多基础服务。本项目只集成 `@zseven-w/sheet-sdk`，没有复制应用代码，使用 Yjs 与独立 TS 服务实现协同。原始快照在相邻参考仓库，可通过 `git rev-parse HEAD` 查看提交。

本次参考提交：`5a25ef5d0cc5cfc72a0ac628f2199968b6c8e94c`。

基于 Jiange SDK（Copyright (c) ZSeven-W，https://github.com/ZSeven-W/jiange）进行开发。上游 SDK 许可允许个人及商业使用并规定来源署名义务；完整协议保存在 `THIRD_PARTY_LICENSE_JIANGE.txt`。上游应用部分商业使用另有授权条款。
