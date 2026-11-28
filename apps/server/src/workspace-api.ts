import { transformWorkbookAxis, rewriteAxisFormula, type AxisChange } from "./axis-transform";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Server } from "node:http";
import { isDeepStrictEqual } from "node:util";
import { publicApiRoute, PublicApiError } from "./public-api";
import { workspaceNodeId } from "@folio/core";
import { populateDemoWorksheet } from "./demo-worksheet";
import { WebSocketServer, WebSocket } from "ws";
import * as Y from "yjs";
import { Workbook } from "@zseven-w/sheet-sdk";
import { seed, workbookFrom } from "@folio/core/sheet";
import type {
  DocMeta,
  SheetSnapshot,
  SheetWorksheet,
  SheetCellBatch,
  SheetBatchResult,
  SheetCellConflict,
  SheetComment,
  SheetAxisOp,
  WorksheetPatch,
  ImportedWorksheet,
  SheetMerge,
} from "@folio/ui/types";
import type { RemoteCollaborator } from "@zseven-w/sheet-sdk/collab";
import type {
  SheetVersionMeta,
  SheetCellHistoryEntry,
  SheetDefinedNameRecord,
} from "@folio/ui/history";

type Room = { doc: Y.Doc };
type Version = {
  meta: SheetVersionMeta;
  snapshot: SheetSnapshot;
  definedNames?: SheetDefinedNameRecord[];
  comments?: SheetComment[];
};
const validRoom = (id: string) => /^[-\w]{1,64}$/.test(id);
const now = () => new Date().toISOString();
function json(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}
class BridgeError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}
async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8 * 1024 * 1024) throw new BridgeError(413, "too_large", "请求超过 8 MB");
    chunks.push(Buffer.from(chunk));
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}
function worksheet(
  id: number,
  nodeId: number,
  title: string,
  pos: number,
  rows = 100,
  cols = 26,
): SheetWorksheet {
  return {
    ...Workbook.create({ sheets: [{ name: title, rows, cols }] }).toSnapshot().sheets[0],
    id,
    nodeId,
    pos,
    revision: 1,
  };
}
function checkSheet(state: SheetSnapshot, id: number) {
  const sheet = state.sheets.find((s) => s.id === id);
  if (!sheet) throw new BridgeError(404, "worksheet_not_found", "工作表不存在，请刷新");
  return sheet;
}
function rectOverlaps(a: SheetMerge, b: SheetMerge) {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}

export function createWorkspaceApi(getRoom: (id: string) => Room) {
  const peers = new Map<string, Map<WebSocket, RemoteCollaborator>>();
  function state(room: Room, nodeId: number): SheetSnapshot {
    const existing = room.doc.getMap<SheetSnapshot>("native").get("snapshot");
    if (existing) return structuredClone({ ...existing, nodeId });
    seed(room.doc, true);
    const names = [...room.doc.getMap<string>("sheets").entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const sheets = workbookFrom(room.doc)
      .toSnapshot()
      .sheets.map((s, i): SheetWorksheet => {
        const oldId = s.title;
        return {
          ...s,
          nodeId,
          title: names.find(([id]) => id === oldId)?.[1] || s.title,
          revision: 1,
          columns: s.columns.map((c, i) => ({ ...c, size: i === 0 ? 120 : 112 })),
          cells: s.cells.map((c) => ({ ...c, revision: 1 })),
          charts:
            room.doc.getMap("meta").get("chart:" + oldId) === "true"
              ? [
                  {
                    id: "initial-chart",
                    type: "column",
                    title: "各区域季度营收对比（万元）",
                    top: 0,
                    left: 0,
                    bottom: 5,
                    right: 4,
                    headerRow: true,
                    x: 38,
                    y: 238,
                    width: 620,
                    height: 330,
                    showLegend: true,
                    showValues: true,
                  },
                ]
              : [],
          sparklines:
            room.doc.getMap("meta").get("revenue:" + oldId) === "true"
              ? Array.from({ length: 5 }, (_, r) => ({
                  id: `spark-${r}`,
                  row: r + 1,
                  col: 8,
                  sourceTop: r + 1,
                  sourceBottom: r + 1,
                  sourceLeft: 1,
                  sourceRight: 4,
                  type: r === 1 || r === 3 ? ("bar" as const) : ("line" as const),
                  showMarkers: true,
                  color: "#3370ff",
                }))
              : [],
          pos: i,
        };
      });
    const snapshot: SheetSnapshot = {
      nodeId,
      workspaceId: 1,
      parentId: null,
      title: room.doc.getMap<string>("meta").get("title") || "未命名表格",
      role: "edit",
      creatorId: 1,
      creatorName: "本地协作",
      driveRevision: 1,
      workbookRevision: 1,
      sheets,
      updatedAt: now(),
    };
    room.doc.getMap("native").set("snapshot", snapshot);
    return structuredClone(snapshot);
  }
  function metadata(s: SheetSnapshot): DocMeta {
    return {
      id: s.nodeId,
      workspaceId: 1,
      workspaceName: "本地协作空间",
      parentId: null,
      title: s.title,
      icon: "",
      kind: "sheet",
      creatorId: 1,
      creatorName: "本地协作",
      createdAt: s.updatedAt,
      updatedAt: s.updatedAt,
      role: "edit",
      driveRevision: s.driveRevision,
      copyMinRole: "view",
      downloadMinRole: "view",
      commentMinRole: "edit",
      permissionsRevision: 1,
    };
  }
  function send(roomId: string, message: unknown) {
    const data = JSON.stringify(message);
    for (const client of peers.get(roomId)?.keys() || [])
      if (client.readyState === WebSocket.OPEN) client.send(data);
  }
  function save(roomId: string, room: Room, s: SheetSnapshot) {
    s.workbookRevision++;
    s.updatedAt = now();
    room.doc.getMap("native").set("snapshot", s);
    send(roomId, { type: "revision", workbookRevision: s.workbookRevision });
  }
  function presence(id: string) {
    send(id, { type: "presence", collaborators: [...(peers.get(id)?.values() || [])] });
  }
  const wsServer = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  function install(server: Server) {
    server.on("upgrade", (req, socket, head) => {
      const url = new URL(req.url || "/", "http://localhost");
      if (!/^\/api\/sheets\/\d+\/ws$/.test(url.pathname)) return;
      const roomId = url.searchParams.get("room") || "";
      if (!validRoom(roomId)) {
        socket.destroy();
        return;
      }
      wsServer.handleUpgrade(req, socket, head, (ws) => {
        const peer: RemoteCollaborator = {
          userId: Number(url.searchParams.get("userId")) || 1,
          name: (url.searchParams.get("name") || "访客").slice(0, 30),
          worksheetId: 0,
          row: 0,
          col: 0,
        };
        if (!peers.has(roomId)) peers.set(roomId, new Map());
        peers.get(roomId)!.set(ws, peer);
        presence(roomId);
        ws.on("message", (raw) => {
          try {
            const bytes = Buffer.isBuffer(raw)
              ? raw
              : Array.isArray(raw)
                ? Buffer.concat(raw)
                : Buffer.from(raw);
            const message = JSON.parse(bytes.toString("utf8"));
            if (message.type === "cursor") {
              const fields = ["worksheetId", "row", "col", "anchorRow", "anchorCol"] as const;
              for (const key of fields)
                if (Number.isSafeInteger(message[key]) && message[key] >= 0)
                  peer[key] = message[key];
              peer.editing = !!message.editing;
              presence(roomId);
            }
          } catch {
            ws.close(1008, "Invalid cursor");
          }
        });
        ws.on("close", () => {
          peers.get(roomId)?.delete(ws);
          presence(roomId);
          if (!peers.get(roomId)?.size) peers.delete(roomId);
        });
        ws.on("error", () => ws.close());
      });
    });
  }
  async function handle(req: IncomingMessage, res: ServerResponse) {
    try {
      const url = new URL(req.url || "/", "http://localhost");
      let path = url.pathname,
        method = req.method || "GET";
      const publicRoom = path.match(/^\/api\/v1\/rooms\/([\w-]{1,64})(?:\/|$)/)?.[1];
      const roomId = String(
        publicRoom || req.headers["x-tongge-room"] || url.searchParams.get("room") || "",
      );
      if (!validRoom(roomId)) throw new BridgeError(400, "invalid_room", "房间链接无效");
      const room = getRoom(roomId),
        nodeId =
          (publicRoom
            ? workspaceNodeId(publicRoom)
            : Number(path.match(/\/api\/(?:sheets|docs)\/(\d+)/)?.[1])) ||
          room.doc.getMap<SheetSnapshot>("native").get("snapshot")?.nodeId ||
          1;
      const uid =
        Number(
          req.headers["x-folio-user-id"] ??
            req.headers["x-misu-user-id"] ??
            req.headers["x-jiange-user-id"],
        ) || 1;
      const name = decodeURIComponent(
        String(
          req.headers["x-folio-name"] ??
            req.headers["x-misu-name"] ??
            req.headers["x-tongge-name"] ??
            "访客",
        ),
      ).slice(0, 30);
      let data = await body(req);
      const s = state(room, nodeId);
      if (path.startsWith("/api/v1/")) {
        if (
          ["POST", "PATCH", "PUT", "DELETE"].includes(method) &&
          /\/worksheets\/\d+\/(cells|values|records)$/.test(path) &&
          typeof data.mutationId === "string"
        ) {
          const receipt = room.doc.getMap<SheetBatchResult>("native-receipts").get(data.mutationId);
          if (receipt) return json(res, { ...receipt, replayed: true });
        }
        const route = publicApiRoute(url, method, data, s);
        if ("response" in route) return json(res, route.response);
        path = route.path;
        method = route.method;
        data = route.data;
      }
      if (path.endsWith("/account-metadata")) return json(res, metadata(s));
      if (path.endsWith("/ancestors")) return json(res, { ancestors: [] });
      if (path === "/api/account-pins")
        return json(res, {
          docs: room.doc.getMap("native-pins").get(String(uid)) ? [metadata(s)] : [],
        });
      if (path.endsWith("/account-pin")) {
        room.doc.getMap("native-pins").set(String(uid), method === "PUT");
        return json(res, {});
      }
      if (path.endsWith("/visit")) return json(res, {});
      if (path.endsWith("/security-policy"))
        return json(res, { workspaceId: 1, watermarkEnabled: false });
      if (path.endsWith("/reference-visibility")) return json(res, { visible: false, revision: 1 });
      if (path.endsWith("/shares-account"))
        return json(res, {
          role: "edit",
          workspaceId: 1,
          members: [...(peers.get(roomId)?.values() || [])].map((p) => ({
            userId: p.userId,
            name: p.name,
            email: `visitor-${p.userId}@local.invalid`,
            role: "edit",
          })),
          subjects: [],
          link: { role: "edit", token: roomId, revision: 1 },
        });
      if (/^\/api\/sheets\/\d+$/.test(path) && method === "GET") return json(res, s);
      if (path.endsWith("/account-title")) {
        if (typeof data.title !== "string" || !data.title.trim())
          throw new BridgeError(400, "invalid_title", "名称不能为空");
        if (data.expectedTitle !== undefined && data.expectedTitle !== s.title)
          throw new BridgeError(409, "title_conflict", "名称已由其他人修改，请刷新");
        s.title = data.title.slice(0, 200);
        s.driveRevision++;
        save(roomId, room, s);
        return json(res, { ...metadata(s), kind: "sheet" });
      }
      if (path.endsWith("/cells") && method === "POST") {
        const batch = data as unknown as SheetCellBatch;
        if (!Array.isArray(batch.cells) || batch.cells.length > 100000 || !batch.mutationId)
          throw new BridgeError(400, "invalid_batch", "无效的单元格操作");
        const receipts = room.doc.getMap<SheetBatchResult>("native-receipts");
        const previous = receipts.get(batch.mutationId);
        if (previous) return json(res, { ...previous, replayed: true });
        const ws = checkSheet(s, batch.worksheetId),
          applied: SheetBatchResult["cells"] = [],
          conflicts: SheetCellConflict[] = [];
        const index = new Map(ws.cells.map((c) => [`${c.rowId}:${c.columnId}`, c]));
        const history = room.doc.getArray<SheetCellHistoryEntry>("native-history").toArray();
        for (const write of batch.cells) {
          const row = ws.rows.findIndex((r) => r.id === write.rowId),
            col = ws.columns.findIndex((c) => c.id === write.columnId);
          if (row < 0 || col < 0)
            throw new BridgeError(400, "invalid_cell", "单元格已不存在，请刷新");
          if (
            write.raw !== undefined &&
            (typeof write.raw !== "string" || write.raw.length > 100000)
          )
            throw new BridgeError(400, "invalid_cell", "单元格内容超过限制");
          const key = `${write.rowId}:${write.columnId}`,
            prev = index.get(key),
            revision = prev?.revision || 0;
          const style = { ...(write.style ?? prev?.style) };
          if (write.stylePatch) {
            for (const [key, value] of Object.entries(write.stylePatch)) {
              if (key === "clearBorders" && value) {
                delete style.borders;
                continue;
              }
              if (value === null) delete (style as Record<string, unknown>)[key];
              else if (value !== undefined) (style as Record<string, unknown>)[key] = value;
            }
          }
          const nextRaw = write.raw ?? prev?.raw ?? "";
          if (nextRaw === (prev?.raw ?? "") && isDeepStrictEqual(style, prev?.style ?? {})) {
            applied.push(
              prev ?? {
                rowId: write.rowId,
                columnId: write.columnId,
                raw: nextRaw,
                style,
                revision,
              },
            );
            continue;
          }
          if (write.expectedRevision !== revision) {
            conflicts.push({
              rowId: write.rowId,
              columnId: write.columnId,
              row,
              col,
              expectedRevision: write.expectedRevision,
              currentRevision: revision,
              currentRaw: prev?.raw || "",
              currentStyle: prev?.style,
              attemptedRaw: write.raw,
              attemptedStyle: write.style,
              attemptedStylePatch: write.stylePatch,
              reason: write.raw !== undefined ? "value_conflict" : "style_conflict",
            });
            continue;
          }
          const next = {
            rowId: write.rowId,
            columnId: write.columnId,
            raw: write.raw ?? prev?.raw ?? "",
            style,
            revision: revision + 1,
          };
          index.set(key, next);
          applied.push(next);
          history.push({
            id: Date.now() * 100 + (history.length % 100),
            sheetId: nodeId,
            worksheetId: ws.id,
            row,
            col,
            prevValue: prev?.raw || "",
            nextValue: next.raw,
            prevFormula: prev?.raw.startsWith("=") ? prev.raw : "",
            nextFormula: next.raw.startsWith("=") ? next.raw : "",
            actorId: uid,
            actorName: name,
            createdAt: now(),
          });
        }
        ws.cells = [...index.values()];
        ws.revision++;
        const result: SheetBatchResult = {
          mutationId: batch.mutationId,
          worksheetId: ws.id,
          workbookRevision: s.workbookRevision + 1,
          cells: applied,
          conflicts,
          replayed: false,
        };
        room.doc.transact(() => {
          save(roomId, room, s);
          receipts.set(batch.mutationId, result);
          if (receipts.size > 500) receipts.delete(receipts.keys().next().value!);
          const log = room.doc.getArray<SheetCellHistoryEntry>("native-history");
          log.delete(0, log.length);
          log.push(history.slice(-3000));
        });
        return json(res, result);
      }
      if (path.endsWith("/worksheets") && method === "POST") {
        const counters = room.doc.getMap<number>("native-counters");
        const id = Math.max(counters.get("worksheet") || 0, ...s.sheets.map((w) => w.id)) + 1;
        counters.set("worksheet", id);
        const ws = worksheet(
          id,
          nodeId,
          typeof data.title === "string" && data.title ? data.title : `Sheet${id}`,
          s.sheets.length,
        );
        s.sheets.push(ws);
        save(roomId, room, s);
        return json(res, { worksheet: ws, workbookRevision: s.workbookRevision });
      }
      const resetMatch = path.match(/\/worksheets\/(\d+)\/reset$/);
      if (resetMatch && method === "POST") {
        const previous = checkSheet(s, Number(resetMatch[1]));
        if (!Number.isSafeInteger(data.expectedRevision))
          throw new BridgeError(400, "expected_revision_required", "重置必须提供工作表版本号");
        if (data.expectedRevision !== previous.revision)
          throw new BridgeError(409, "worksheet_conflict", "工作表已变化，请重新读取后重置");
        const rows = data.rowCount ?? 100,
          cols = data.columnCount ?? 26;
        if (
          typeof rows !== "number" ||
          typeof cols !== "number" ||
          !Number.isSafeInteger(rows) ||
          !Number.isSafeInteger(cols) ||
          rows < 1 ||
          rows > 10000 ||
          cols < 1 ||
          cols > 1000 ||
          rows * cols > 1000000
        )
          throw new BridgeError(400, "invalid_dimensions", "工作表尺寸无效");
        if (
          data.template !== undefined &&
          data.template !== "blank" &&
          data.template !== "showcase"
        )
          throw new BridgeError(400, "invalid_template", "模板不存在");
        if (data.template === "showcase" && (rows < 36 || cols < 14))
          throw new BridgeError(400, "invalid_dimensions", "示例模板至少需要 36 行、14 列");
        const fresh = worksheet(previous.id, nodeId, previous.title, previous.pos, rows, cols);
        const counters = room.doc.getMap<number>("native-counters"),
          counterKey = `axis:${fresh.id}`;
        let nextAxis = Math.max(
          counters.get(counterKey) || 0,
          ...previous.rows.map((axis) => axis.id),
          ...previous.columns.map((axis) => axis.id),
        );
        fresh.rows.forEach((axis) => {
          axis.id = ++nextAxis;
        });
        fresh.columns.forEach((axis) => {
          axis.id = ++nextAxis;
        });
        fresh.revision = previous.revision + 1;
        if (data.template === "showcase") populateDemoWorksheet(fresh);
        const cellRevision = Math.max(0, ...previous.cells.map((cell) => cell.revision)) + 1;
        fresh.cells.forEach((cell) => {
          cell.revision = cellRevision;
        });
        s.sheets = s.sheets.map((sheet) => (sheet.id === fresh.id ? fresh : sheet));
        room.doc.transact(() => {
          counters.set(counterKey, nextAxis);
          const comments = room.doc.getMap<SheetComment>("native-comments");
          for (const [id, comment] of comments)
            if (comment.worksheetId === fresh.id) comments.delete(id);
          save(roomId, room, s);
        });
        return json(res, { worksheet: fresh, workbookRevision: s.workbookRevision });
      }
      const worksheetMatch = path.match(/\/worksheets\/(\d+)(\/axes)?$/);
      if (worksheetMatch) {
        const ws = checkSheet(s, Number(worksheetMatch[1]));
        if (method === "DELETE") {
          if (s.sheets.length <= 1)
            throw new BridgeError(400, "last_worksheet", "至少保留一个工作表");
          s.sheets = s.sheets.filter((w) => w.id !== ws.id);
          save(roomId, room, s);
          return json(res, { workbookRevision: s.workbookRevision });
        }
        if (worksheetMatch[2]) {
          const op = data as unknown as SheetAxisOp;
          if (op.expectedRevision !== undefined && op.expectedRevision !== ws.revision)
            throw new BridgeError(409, "worksheet_conflict", "工作表已变化，请重新读取后操作", {
              worksheet: ws,
              workbookRevision: s.workbookRevision,
            });
          if (
            !/^(insert|delete|resize)_(row|col)$/.test(op.op) ||
            !Number.isSafeInteger(op.index) ||
            op.index < 0
          )
            throw new BridgeError(400, "invalid_axis", "无效的行列操作");
          const isRow = op.op.endsWith("_row"),
            axes = isRow ? ws.rows : ws.columns;
          const requestedCount = op.count ?? 1;
          if (!Number.isSafeInteger(requestedCount) || requestedCount < 1 || requestedCount > 1000)
            throw new BridgeError(400, "invalid_count", "每次请操作 1 到 1000 行或列");
          const inserting = op.op.startsWith("insert"),
            deleting = op.op.startsWith("delete");
          if (op.index > axes.length || (!inserting && op.index === axes.length))
            throw new BridgeError(400, "invalid_axis", "行列索引超出范围");
          const count = inserting
            ? requestedCount
            : Math.min(requestedCount, axes.length - op.index);
          if (inserting && axes.length + count > 10000)
            throw new BridgeError(400, "axis_limit", "最多支持 10000 行或列");
          if (deleting && axes.length <= count)
            throw new BridgeError(400, "last_axis", "至少保留一行和一列");
          const beforeDelete = deleting ? structuredClone(s) : undefined;
          const change: AxisChange | undefined =
            inserting || deleting
              ? {
                  axis: isRow ? "row" : "col",
                  kind: inserting ? "insert" : "delete",
                  index: op.index,
                  count,
                }
              : undefined;
          const names = room.doc.getMap<SheetDefinedNameRecord[]>("native-names");
          const priorNames = names.get("items") ?? [];
          const comments = room.doc.getMap<SheetComment>("native-comments");
          const priorComments = [...comments.values()];
          const nextNames = change
            ? priorNames.map((item) => {
                const leading = item.ref.startsWith("=");
                const rewritten = rewriteAxisFormula(
                  leading ? item.ref : "=" + item.ref,
                  item.sheetId ?? s.sheets[0].id,
                  ws,
                  change,
                );
                return { ...item, ref: leading ? rewritten : rewritten.slice(1) };
              })
            : priorNames;
          if (change) transformWorkbookAxis(s, ws, change);
          let removedIds = new Set<number>();
          if (op.op.startsWith("insert")) {
            const counters = room.doc.getMap<number>("native-counters"),
              counterKey = `axis:${ws.id}`;
            let id =
              Math.max(
                counters.get(counterKey) || 0,
                ...ws.rows.map((r) => r.id),
                ...ws.columns.map((c) => c.id),
              ) + 1;
            counters.set(counterKey, id + count - 1);
            axes.splice(
              op.index,
              0,
              ...Array.from({ length: count }, () => ({
                id: id++,
                pos: 0,
                size: isRow ? 27 : 112,
              })),
            );
          } else if (op.op.startsWith("delete")) {
            if (axes.length <= count) throw new BridgeError(400, "last_axis", "至少保留一行和一列");
            removedIds = new Set(axes.splice(op.index, count).map((a) => a.id));
            ws.cells = ws.cells.filter((c) => !removedIds.has(isRow ? c.rowId : c.columnId));
          } else {
            if (!axes[op.index] || typeof op.size !== "number" || op.size < 12 || op.size > 2000)
              throw new BridgeError(400, "invalid_size", "尺寸应在 12 到 2000 之间");
            axes.slice(op.index, op.index + count).forEach((axis) => {
              axis.size = op.size;
            });
          }
          axes.forEach((a, i) => (a.pos = i));
          ws.revision++;
          let backupVersionId: number | undefined;
          room.doc.transact(() => {
            if (beforeDelete) {
              const versions = room.doc.getMap<Version>("native-versions");
              backupVersionId = Math.max(Date.now(), ...Array.from(versions.keys(), Number)) + 1;
              const meta: SheetVersionMeta = {
                id: backupVersionId,
                sheetId: nodeId,
                label: `删除第 ${op.index + 1} ${isRow ? "行" : "列"}前自动备份`,
                autoSaved: true,
                createdBy: uid,
                actorName: name,
                createdAt: now(),
                worksheetCount: beforeDelete.sheets.length,
                cellCount: beforeDelete.sheets.reduce(
                  (total, sheet) => total + sheet.cells.length,
                  0,
                ),
              };
              versions.set(String(meta.id), {
                meta,
                snapshot: beforeDelete,
                definedNames: priorNames,
                comments: priorComments,
              });
              const automatic = [...versions.values()]
                .filter((version) => version.meta.autoSaved)
                .sort((a, b) => b.meta.id - a.meta.id);
              for (const old of automatic.slice(20)) versions.delete(String(old.meta.id));
            }
            if (change) names.set("items", nextNames);
            for (const [id, comment] of comments)
              if (
                comment.worksheetId === ws.id &&
                removedIds.has(isRow ? comment.rowId : comment.columnId)
              )
                comments.delete(id);
            save(roomId, room, s);
          });
          return json(res, {
            worksheet: ws,
            workbookRevision: s.workbookRevision,
            backupVersionId,
          });
        }
        const patch = data as WorksheetPatch;
        if (patch.expectedRevision !== undefined && patch.expectedRevision !== ws.revision)
          throw new BridgeError(409, "worksheet_conflict", "工作表已变化，请刷新", {
            worksheet: ws,
            workbookRevision: s.workbookRevision,
          });
        if (patch.mergeOp) {
          const { op, rect } = patch.mergeOp;
          if (op === "merge") {
            const overlaps = ws.merges.filter((m) => rectOverlaps(m, rect));
            if (overlaps.length && !patch.mergeOp.force)
              throw new BridgeError(409, "merge_overlap_conflict", "合并区域重叠", {
                worksheet: ws,
                workbookRevision: s.workbookRevision,
              });
            ws.merges = [...ws.merges.filter((m) => !rectOverlaps(m, rect)), rect];
          } else ws.merges = ws.merges.filter((m) => !rectOverlaps(m, rect));
        }
        const allowed = [
          "title",
          "pos",
          "frozenRows",
          "frozenCols",
          "merges",
          "filter",
          "validations",
          "conditionalFormats",
          "protectedRanges",
          "charts",
          "pivotTables",
          "sparklines",
          "outlineGroups",
        ] as const;
        for (const key of allowed)
          if (patch[key] !== undefined) Object.assign(ws, { [key]: patch[key] });
        ws.revision++;
        s.sheets.sort((a, b) => a.pos - b.pos || a.id - b.id);
        save(roomId, room, s);
        return json(res, { worksheet: ws, workbookRevision: s.workbookRevision });
      }
      if (path.endsWith("/import-xlsx") && method === "POST") {
        const imported = data.sheets as ImportedWorksheet[];
        if (!Array.isArray(imported) || !imported.length || imported.length > 50)
          throw new BridgeError(400, "invalid_import", "无效的 Excel 文件");
        if (data.expectedWorkbookRevision !== s.workbookRevision)
          throw new BridgeError(409, "workbook_conflict", "其他成员已编辑，请重新导入");
        s.sheets = imported.map((sheet, i) => {
          if (sheet.rows > 10000 || sheet.cols > 1000 || sheet.rows * sheet.cols > 1000000)
            throw new BridgeError(413, "import_limit", "导入工作表过大");
          const ws = worksheet(i + 1, nodeId, sheet.title, i, sheet.rows, sheet.cols);
          ws.merges = sheet.merges || [];
          ws.frozenRows = sheet.frozenRows || 0;
          ws.frozenCols = sheet.frozenCols || 0;
          ws.cells = sheet.cells.map((c) => ({
            rowId: ws.rows[c.row].id,
            columnId: ws.columns[c.col].id,
            raw: c.raw,
            style: c.style,
            revision: 1,
          }));
          return ws;
        });
        save(roomId, room, s);
        return json(res, s);
      }
      if (path.endsWith("/defined-names")) {
        const map = room.doc.getMap<SheetDefinedNameRecord[]>("native-names");
        if (method === "PUT") {
          if (!Array.isArray(data.definedNames))
            throw new BridgeError(400, "invalid_names", "无效名称");
          map.set("items", data.definedNames as SheetDefinedNameRecord[]);
          save(roomId, room, s);
        }
        return json(res, { definedNames: map.get("items") || [] });
      }
      const comments = room.doc.getMap<SheetComment>("native-comments"),
        commentMatch = path.match(/\/comments(?:\/(\d+))?$/);
      if (commentMatch) {
        if (method === "GET") return json(res, { comments: [...comments.values()] });
        if (method === "POST") {
          const id = Date.now();
          const comment: SheetComment = {
            id,
            nodeId,
            worksheetId: Number(data.worksheetId),
            rowId: Number(data.rowId),
            columnId: Number(data.columnId),
            authorId: uid,
            authorName: name,
            body: (typeof data.body === "string" ? data.body : "").slice(0, 10000),
            resolved: false,
            createdAt: now(),
            updatedAt: now(),
          };
          comments.set(String(id), comment);
          save(roomId, room, s);
          return json(res, { comment });
        }
        const id = commentMatch[1],
          comment = comments.get(id);
        if (!comment) throw new BridgeError(404, "comment_not_found", "评论不存在");
        if (method === "DELETE") {
          comments.delete(id);
          save(roomId, room, s);
          return json(res, {});
        }
        const next = {
          ...comment,
          ...(typeof data.body === "string" ? { body: data.body.slice(0, 10000) } : {}),
          ...(typeof data.resolved === "boolean" ? { resolved: data.resolved } : {}),
          updatedAt: now(),
        };
        comments.set(id, next);
        save(roomId, room, s);
        return json(res, { comment: next });
      }
      const versions = room.doc.getMap<Version>("native-versions");
      if (path.endsWith("/versions")) {
        if (method === "GET")
          return json(res, {
            versions: [...versions.values()].map((v) => v.meta).sort((a, b) => b.id - a.id),
          });
        const meta: SheetVersionMeta = {
          id: Math.max(Date.now(), ...Array.from(versions.keys(), Number)) + 1,
          sheetId: nodeId,
          label: (typeof data.label === "string" ? data.label : "手动版本").slice(0, 200),
          autoSaved: false,
          createdBy: uid,
          actorName: name,
          createdAt: now(),
          worksheetCount: s.sheets.length,
          cellCount: s.sheets.reduce((n, w) => n + w.cells.length, 0),
        };
        versions.set(String(meta.id), {
          meta,
          snapshot: s,
          definedNames:
            room.doc.getMap<SheetDefinedNameRecord[]>("native-names").get("items") ?? [],
          comments: [...comments.values()],
        });
        return json(res, { version: meta });
      }
      const restore = path.match(/\/versions\/(\d+)\/restore$/);
      if (restore) {
        const v = versions.get(restore[1]);
        if (!v) throw new BridgeError(404, "version_not_found", "版本不存在");
        const restored = structuredClone(v.snapshot);
        restored.workbookRevision = s.workbookRevision;
        restored.driveRevision = s.driveRevision + 1;
        for (const ws of restored.sheets) {
          const current = s.sheets.find((w) => w.id === ws.id);
          ws.revision = Math.max(ws.revision, current?.revision || 0) + 1;
          const cells = new Map(
            current?.cells.map((c) => [`${c.rowId}:${c.columnId}`, c.revision]) || [],
          );
          for (const cell of ws.cells)
            cell.revision =
              Math.max(cell.revision || 0, cells.get(`${cell.rowId}:${cell.columnId}`) || 0) + 1;
        }
        room.doc.transact(() => {
          if (v.definedNames)
            room.doc.getMap<SheetDefinedNameRecord[]>("native-names").set("items", v.definedNames);
          if (v.comments) {
            comments.clear();
            for (const comment of v.comments) comments.set(String(comment.id), comment);
          }
          save(roomId, room, restored);
        });
        return json(res, restored);
      }
      if (path.endsWith("/cell-history"))
        return json(res, {
          entries: room.doc
            .getArray<SheetCellHistoryEntry>("native-history")
            .toArray()
            .filter(
              (e) =>
                e.worksheetId === Number(url.searchParams.get("worksheetId")) &&
                e.row === Number(url.searchParams.get("row")) &&
                e.col === Number(url.searchParams.get("col")),
            )
            .reverse()
            .slice(0, 50),
        });
      throw new BridgeError(
        501,
        "not_integrated",
        "此功能需要完整服务端支持，当前协作服务尚未接入",
      );
    } catch (error) {
      const err =
        error instanceof BridgeError || error instanceof PublicApiError
          ? error
          : new BridgeError(
              400,
              "invalid_request",
              error instanceof Error ? error.message : "请求无效",
            );
      json(res, { error: err.code, message: err.message, ...err.details }, err.status);
    }
  }
  return { handle, install };
}
