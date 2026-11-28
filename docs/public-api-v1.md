# 对外 API v1 与独立客户端

基础路径：`http://localhost:3001/api/v1/rooms/{room}`。room 就是页面链接里的房间标识，不需要 nodeId 或内部行列 ID。旧内部接口仍兼容；早期临时调用文件已收敛到独立客户端，新的业务接入优先使用这里的协议。

## 其他 TypeScript 项目接入

客户端包 `packages/client` 没有 UI 和运行时依赖，Vite+ 负责构建 JavaScript、类型声明和 sourcemap。

```powershell
# 在本仓库构建一次
vp run @folio/client#build

# 在另一个项目安装本地包；不会自动发布到 npm
pnpm add ../folio/packages/client
```

```ts
import { createClient } from "@folio/client";

const api = createClient({
  baseUrl: "http://localhost:3001",
  room: "你的房间标识",
  userId: 90001,
  name: "订单系统",
});
const { worksheet } = await api.createWorksheet("订单");
const id = worksheet.id;

// 二维数据导入；null 表示清空，数字 / 布尔值自动转换为原始文本。
await api.writeValues(id, "A1", [
  ["订单号", "金额"],
  ["A001", 100],
]);
const range = await api.readValues(id, "A1:B10");
console.log(range.values, range.revisions);

// 按表头直接操作业务记录，无需自行转换列号。
await api.appendRecords(id, [{ 订单号: "A002", 金额: 200 }]);
const page = await api.listRecords(id, { offset: 0, limit: 20 });
console.log(page.records, page.total);

// rowNumber 是实际工作表行号，从 1 开始；不是分页内的序号。
await api.updateRecords(id, [{ rowNumber: 2, values: { 金额: 150 } }], {
  expectedWorksheetRevision: page.worksheetRevision,
});
await api.deleteRecords(id, [3]); // 清空这一行中有表头的列，不移动其他行

// 单元格和格式
const { cells } = await api.readCells(id, "B2");
const written = await api.writeCells(id, [
  { address: "B2", raw: 160, expectedRevision: cells[0].revision, stylePatch: { bold: true } },
  { address: "C2", raw: "=SUM(B2:B10)" },
]);
console.log(written.conflicts); // HTTP 成功也要检查部分冲突
```

同批地址不能重复；内容和格式可以像上面的 B2 一样放在同一项里。

## 能力与 HTTP 路由

下表路径均相对于 `/api/v1/rooms/{room}`，所有写入均经过 UI 共用的保存流程，成功后通知在线页面刷新。

| 能力                             | HTTP                                                                     | 客户端方法                                       |
| -------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| 工作簿读取 / 改名                | GET / PATCH `/workbook`                                                  | getWorkbook / updateWorkbook                     |
| 工作表列表 / 新建                | GET / POST `/worksheets`                                                 | listWorksheets / createWorksheet                 |
| 工作表读取 / 设置 / 删除         | GET / PATCH / DELETE `/worksheets/{id}`                                  | getWorksheet / updateWorksheet / deleteWorksheet |
| 地址范围读取（内容、格式和版本） | GET `/worksheets/{id}/cells?range=A1:D10`                                | readCells                                        |
| 批量地址写入 / 格式修改          | PATCH `/worksheets/{id}/cells`                                           | writeCells                                       |
| 清空范围内容                     | DELETE `/worksheets/{id}/cells`，body: `{range}`                         | clearRange                                       |
| 二维数据读取                     | GET `/worksheets/{id}/values?range=A1:D10`                               | readValues                                       |
| 二维数据写入                     | PUT `/worksheets/{id}/values`，body: `{start,values}`                    | writeValues                                      |
| 记录分页                         | GET `/worksheets/{id}/records?headerRow=1&offset=0&limit=20`             | listRecords                                      |
| 记录追加                         | POST `/worksheets/{id}/records`，body: `{records:[{列名:值}]}`           | appendRecords                                    |
| 记录更新                         | PATCH `/worksheets/{id}/records`，body: `{records:[{rowNumber,values}]}` | updateRecords                                    |
| 记录清除                         | DELETE `/worksheets/{id}/records`，body: `{rowNumbers:[2,3]}`            | deleteRecords                                    |
| 行列追加 / 删除 / 调整大小       | POST `/worksheets/{id}/axes`                                             | updateAxes                                       |
| 历史版本列表 / 创建              | GET / POST `/versions`                                                   | listVersions / createVersion                     |
| 恢复历史版本                     | POST `/versions/{id}/restore`                                            | restoreVersion                                   |

例如 Python / Go / Java 可直接请求：

```http
PATCH /api/v1/rooms/demo/worksheets/1/cells
Content-Type: application/json
X-Folio-User-Id: 90001

{"mutationId":"order-sync-1001","cells":[{"address":"D2","raw":3451}]}
```

操作人名称使用 `X-Folio-Name`，先进行 URL 编码；客户端会自动完成。原有协议头仍兼容，但 v1 接入无需旧品牌头。

## 并发、重试和边界

重置单个工作表可调用 `resetWorksheet(id, { expectedRevision, template: 'blank' })`，HTTP 路径为 `POST /worksheets/{id}/reset`。默认 100 行、26 列，也可指定 rowCount / columnCount。它保留工作表 ID、名称和排序，清空该表旧内容、格式、验证、图表和评论，不修改其他工作表；每次重置都生成新的行列 ID，避免旧编辑请求误写新数据。重置不是幂等操作，超时后先读取确认状态；需要恢复时，应事先 createVersion 保存版本。

- 单元格精确并发检查使用 `expectedRevision`；表格范围或记录修改可使用 `expectedWorksheetRevision`。不传时以服务端收到请求时的当前快照为基础，不保护“更早读出、稍后写回”的业务意图。
- 批量结果中 `cells` 已保存，`conflicts` 未保存；接口不自动覆盖冲突。工作表整体版本不符返回 HTTP 409，整批不写入。其他 HTTP 错误抛出 `ClientApiError`。
- 同一次业务操作超时重试时复用 `mutationId`，不同操作使用不同 ID。服务端缓存最近 500 个批次回执；不承诺永久幂等。appendRecords 等方法的第三个参数可以传入它。
- 记录默认第一行作为表头，空列名跳过，非空列名必须唯一。值为原始字符串，公式不返回计算后的结果。空白记录不出现在分页中；不会创建数据库主键或替你决定订单号等字段。
- 范围必须在现有行列内，二维数组必须为矩形，每批最多 100000 个单元格、JSON 请求最多 8 MB。记录分页每页最多 1000 条。数据超出范围时，先用 updateAxes 在末尾追加行列。
- deleteRecords 和 clearRange 清空内容，保留格式与物理行。实际删除整行应调用 updateAxes；支持中间插删并同步更新公式引用、图表、验证、合并和命名引用；无法解析的公式拒绝修改。可传 expectedRevision 防止旧结构覆盖，删除返回 backupVersionId 用于历史恢复。恢复版本会替换整个房间的工作簿。
- 当前仍为可信内网服务，没有真实账号鉴权或 API Key；操作人头只是记录信息。浏览器跨域直连没有配置 CORS，应通过调用项目的后端或同源代理接入。

客户端主入口使用 `createClient` 和 `ClientApiError`；旧名称 `createFolioClient`、`FolioApiError` 保留为兼容别名，指向同一实现。协议请求头保持兼容。
