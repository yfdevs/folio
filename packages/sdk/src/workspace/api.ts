import { submitCells } from "./cells";
import { createWorkspacePresence } from "../collaboration/workspace-presence";
import { json, body, BridgeError } from "../http/workspace";
import { validRoom } from "./identity";
import { loadWorkbookSnapshot, createWorksheet, now } from "./snapshot";
import { toDocumentMetadata } from "./metadata";
import type { Room, Version } from "./types";
import { transformWorkbookAxis, rewriteAxisFormula, type AxisChange } from "./axis-transform";
import type { IncomingMessage, ServerResponse } from "node:http";
import { publicApiRoute, PublicApiError } from "./public-api";
import { workspaceNodeId } from "@folio/core";
import type {
  SheetSnapshot,
  SheetCellBatch,
  SheetBatchResult,
  SheetComment,
  SheetAxisOp,
  WorksheetPatch,
  ImportedWorksheet,
  SheetMerge,
} from "@folio/core/sheet";
import type {
  SheetVersionMeta,
  SheetCellHistoryEntry,
  SheetDefinedNameRecord,
} from "@folio/core/sheet";

function requireWorksheet(snapshot: SheetSnapshot, id: number) {
  const sheet = snapshot.sheets.find((candidate) => candidate.id === id);
  if (!sheet) throw new BridgeError(404, "worksheet_not_found", "工作表不存在，请刷新");
  return sheet;
}
function rectOverlaps(a: SheetMerge, b: SheetMerge) {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}

export function createWorkspaceApi(
  getRoom: (id: string) => Room,
  assertAccessible: (room: string) => void = () => {},
  resolveId: (id: string) => string = (id) => id,
) {
  const { send, install, collaborators, close, disconnect } = createWorkspacePresence(
    assertAccessible,
    resolveId,
  );
  function save(roomId: string, room: Room, snapshot: SheetSnapshot) {
    snapshot.workbookRevision++;
    snapshot.updatedAt = now();
    room.doc.getMap("native").set("snapshot", snapshot);
    send(roomId, { type: "revision", workbookRevision: snapshot.workbookRevision });
  }
  async function handle(req: IncomingMessage, res: ServerResponse, requestUrl = req.url || "/") {
    try {
      const url = new URL(requestUrl, "http://localhost");
      let path = url.pathname,
        method = req.method || "GET";
      const publicRoom = path.match(/^\/api\/v1\/rooms\/([\w-]{1,64})(?:\/|$)/)?.[1];
      const roomId = resolveId(
        String(publicRoom || req.headers["x-tongge-room"] || url.searchParams.get("room") || ""),
      );
      if (!validRoom(roomId)) throw new BridgeError(400, "invalid_room", "房间链接无效");
      assertAccessible(roomId);
      const room = getRoom(roomId),
        nodeId =
          (publicRoom ||
          resolveId(String(req.headers["x-tongge-room"] || "")) !==
            String(req.headers["x-tongge-room"] || "")
            ? workspaceNodeId(roomId)
            : Number(path.match(/\/api\/(?:sheets|docs)\/(\d+)/)?.[1])) ||
          room.doc.getMap<SheetSnapshot>("native").get("snapshot")?.nodeId ||
          1;
      const userId =
        Number(
          req.headers["x-user-id"] ??
            req.headers["x-misu-user-id"] ??
            req.headers["x-jiange-user-id"],
        ) || 1;
      const actorName = decodeURIComponent(
        String(
          req.headers["x-user-name"] ??
            req.headers["x-misu-name"] ??
            req.headers["x-tongge-name"] ??
            "访客",
        ),
      ).slice(0, 30);
      let payload = await body(req);
      assertAccessible(roomId);
      const snapshot = loadWorkbookSnapshot(room, nodeId);
      if (path.startsWith("/api/v1/")) {
        if (
          ["POST", "PATCH", "PUT", "DELETE"].includes(method) &&
          /\/worksheets\/\d+\/(cells|values|records)$/.test(path) &&
          typeof payload.mutationId === "string"
        ) {
          const receipt = room.doc
            .getMap<SheetBatchResult>("native-receipts")
            .get(payload.mutationId);
          if (receipt) return json(res, { ...receipt, replayed: true });
        }
        const route = publicApiRoute(url, method, payload, snapshot);
        if ("response" in route) return json(res, route.response);
        path = route.path;
        method = route.method;
        payload = route.data;
      }
      if (path.endsWith("/account-metadata")) return json(res, toDocumentMetadata(snapshot));
      if (path.endsWith("/ancestors")) return json(res, { ancestors: [] });
      if (path === "/api/account-pins")
        return json(res, {
          docs: room.doc.getMap("native-pins").get(String(userId))
            ? [toDocumentMetadata(snapshot)]
            : [],
        });
      if (path.endsWith("/account-pin")) {
        room.doc.getMap("native-pins").set(String(userId), method === "PUT");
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
          members: collaborators(roomId).map((p) => ({
            userId: p.userId,
            name: p.name,
            email: `visitor-${p.userId}@local.invalid`,
            role: "edit",
          })),
          subjects: [],
          link: { role: "edit", token: roomId, revision: 1 },
        });
      if (/^\/api\/sheets\/\d+$/.test(path) && method === "GET") return json(res, snapshot);
      if (path.endsWith("/account-title")) {
        if (typeof payload.title !== "string" || !payload.title.trim())
          throw new BridgeError(400, "invalid_title", "名称不能为空");
        if (payload.expectedTitle !== undefined && payload.expectedTitle !== snapshot.title)
          throw new BridgeError(409, "title_conflict", "名称已由其他人修改，请刷新");
        snapshot.title = payload.title.slice(0, 200);
        snapshot.driveRevision++;
        save(roomId, room, snapshot);
        return json(res, { ...toDocumentMetadata(snapshot), kind: "sheet" });
      }
      if (path.endsWith("/cells") && method === "POST") {
        const result = submitCells(
          {
            room,
            snapshot: snapshot,
            batch: payload as unknown as SheetCellBatch,
            nodeId,
            actor: { id: userId, name: actorName },
          },
          (snapshot) => save(roomId, room, snapshot),
        );
        return json(res, result);
      }
      if (path.endsWith("/worksheets") && method === "POST") {
        const counters = room.doc.getMap<number>("native-counters");
        const id =
          Math.max(counters.get("worksheet") || 0, ...snapshot.sheets.map((w) => w.id)) + 1;
        counters.set("worksheet", id);
        const targetSheet = createWorksheet(
          id,
          nodeId,
          typeof payload.title === "string" && payload.title ? payload.title : `Sheet${id}`,
          snapshot.sheets.length,
        );
        snapshot.sheets.push(targetSheet);
        save(roomId, room, snapshot);
        return json(res, { worksheet: targetSheet, workbookRevision: snapshot.workbookRevision });
      }
      const resetMatch = path.match(/\/worksheets\/(\d+)\/reset$/);
      if (resetMatch && method === "POST") {
        const previous = requireWorksheet(snapshot, Number(resetMatch[1]));
        if (!Number.isSafeInteger(payload.expectedRevision))
          throw new BridgeError(400, "expected_revision_required", "重置必须提供工作表版本号");
        if (payload.expectedRevision !== previous.revision)
          throw new BridgeError(409, "worksheet_conflict", "工作表已变化，请重新读取后重置");
        const rows = payload.rowCount ?? 100,
          cols = payload.columnCount ?? 26;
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
        if (payload.template !== undefined && payload.template !== "blank")
          throw new BridgeError(400, "invalid_template", "模板不存在");
        const fresh = createWorksheet(
          previous.id,
          nodeId,
          previous.title,
          previous.pos,
          rows,
          cols,
        );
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
        const cellRevision = Math.max(0, ...previous.cells.map((cell) => cell.revision)) + 1;
        fresh.cells.forEach((cell) => {
          cell.revision = cellRevision;
        });
        snapshot.sheets = snapshot.sheets.map((sheet) => (sheet.id === fresh.id ? fresh : sheet));
        room.doc.transact(() => {
          counters.set(counterKey, nextAxis);
          const comments = room.doc.getMap<SheetComment>("native-comments");
          for (const [id, comment] of comments)
            if (comment.worksheetId === fresh.id) comments.delete(id);
          save(roomId, room, snapshot);
        });
        return json(res, { worksheet: fresh, workbookRevision: snapshot.workbookRevision });
      }
      const worksheetMatch = path.match(/\/worksheets\/(\d+)(\/axes)?$/);
      if (worksheetMatch) {
        const targetSheet = requireWorksheet(snapshot, Number(worksheetMatch[1]));
        if (method === "DELETE") {
          if (snapshot.sheets.length <= 1)
            throw new BridgeError(400, "last_worksheet", "至少保留一个工作表");
          snapshot.sheets = snapshot.sheets.filter((w) => w.id !== targetSheet.id);
          save(roomId, room, snapshot);
          return json(res, { workbookRevision: snapshot.workbookRevision });
        }
        if (worksheetMatch[2]) {
          const op = payload as unknown as SheetAxisOp;
          if (op.expectedRevision !== undefined && op.expectedRevision !== targetSheet.revision)
            throw new BridgeError(409, "worksheet_conflict", "工作表已变化，请重新读取后操作", {
              worksheet: targetSheet,
              workbookRevision: snapshot.workbookRevision,
            });
          if (
            !/^(insert|delete|resize)_(row|col)$/.test(op.op) ||
            !Number.isSafeInteger(op.index) ||
            op.index < 0
          )
            throw new BridgeError(400, "invalid_axis", "无效的行列操作");
          const isRow = op.op.endsWith("_row"),
            axes = isRow ? targetSheet.rows : targetSheet.columns;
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
          const beforeDelete = deleting ? structuredClone(snapshot) : undefined;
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
                  item.sheetId ?? snapshot.sheets[0].id,
                  targetSheet,
                  change,
                );
                return { ...item, ref: leading ? rewritten : rewritten.slice(1) };
              })
            : priorNames;
          if (change) transformWorkbookAxis(snapshot, targetSheet, change);
          let removedIds = new Set<number>();
          if (op.op.startsWith("insert")) {
            const counters = room.doc.getMap<number>("native-counters"),
              counterKey = `axis:${targetSheet.id}`;
            let id =
              Math.max(
                counters.get(counterKey) || 0,
                ...targetSheet.rows.map((r) => r.id),
                ...targetSheet.columns.map((c) => c.id),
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
            targetSheet.cells = targetSheet.cells.filter(
              (c) => !removedIds.has(isRow ? c.rowId : c.columnId),
            );
          } else {
            if (!axes[op.index] || typeof op.size !== "number" || op.size < 12 || op.size > 2000)
              throw new BridgeError(400, "invalid_size", "尺寸应在 12 到 2000 之间");
            axes.slice(op.index, op.index + count).forEach((axis) => {
              axis.size = op.size;
            });
          }
          axes.forEach((a, i) => (a.pos = i));
          targetSheet.revision++;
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
                createdBy: userId,
                actorName: actorName,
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
                comment.worksheetId === targetSheet.id &&
                removedIds.has(isRow ? comment.rowId : comment.columnId)
              )
                comments.delete(id);
            save(roomId, room, snapshot);
          });
          return json(res, {
            worksheet: targetSheet,
            workbookRevision: snapshot.workbookRevision,
            backupVersionId,
          });
        }
        const patch = payload as WorksheetPatch;
        if (patch.expectedRevision !== undefined && patch.expectedRevision !== targetSheet.revision)
          throw new BridgeError(409, "worksheet_conflict", "工作表已变化，请刷新", {
            worksheet: targetSheet,
            workbookRevision: snapshot.workbookRevision,
          });
        if (patch.mergeOp) {
          const { op, rect } = patch.mergeOp;
          if (op === "merge") {
            const overlaps = targetSheet.merges.filter((m) => rectOverlaps(m, rect));
            if (overlaps.length && !patch.mergeOp.force)
              throw new BridgeError(409, "merge_overlap_conflict", "合并区域重叠", {
                worksheet: targetSheet,
                workbookRevision: snapshot.workbookRevision,
              });
            targetSheet.merges = [
              ...targetSheet.merges.filter((m) => !rectOverlaps(m, rect)),
              rect,
            ];
          } else targetSheet.merges = targetSheet.merges.filter((m) => !rectOverlaps(m, rect));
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
          if (patch[key] !== undefined) Object.assign(targetSheet, { [key]: patch[key] });
        targetSheet.revision++;
        snapshot.sheets.sort((a, b) => a.pos - b.pos || a.id - b.id);
        save(roomId, room, snapshot);
        return json(res, { worksheet: targetSheet, workbookRevision: snapshot.workbookRevision });
      }
      if (path.endsWith("/import-xlsx") && method === "POST") {
        const imported = payload.sheets as ImportedWorksheet[];
        if (!Array.isArray(imported) || !imported.length || imported.length > 50)
          throw new BridgeError(400, "invalid_import", "无效的 Excel 文件");
        if (payload.expectedWorkbookRevision !== snapshot.workbookRevision)
          throw new BridgeError(409, "workbook_conflict", "其他成员已编辑，请重新导入");
        snapshot.sheets = imported.map((sheet, i) => {
          if (sheet.rows > 10000 || sheet.cols > 1000 || sheet.rows * sheet.cols > 1000000)
            throw new BridgeError(413, "import_limit", "导入工作表过大");
          const targetSheet = createWorksheet(
            i + 1,
            nodeId,
            sheet.title,
            i,
            sheet.rows,
            sheet.cols,
          );
          targetSheet.merges = sheet.merges || [];
          targetSheet.frozenRows = sheet.frozenRows || 0;
          targetSheet.frozenCols = sheet.frozenCols || 0;
          targetSheet.cells = sheet.cells.map((c) => ({
            rowId: targetSheet.rows[c.row].id,
            columnId: targetSheet.columns[c.col].id,
            raw: c.raw,
            style: c.style,
            revision: 1,
          }));
          return targetSheet;
        });
        save(roomId, room, snapshot);
        return json(res, snapshot);
      }
      if (path.endsWith("/defined-names")) {
        const map = room.doc.getMap<SheetDefinedNameRecord[]>("native-names");
        if (method === "PUT") {
          if (!Array.isArray(payload.definedNames))
            throw new BridgeError(400, "invalid_names", "无效名称");
          map.set("items", payload.definedNames as SheetDefinedNameRecord[]);
          save(roomId, room, snapshot);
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
            worksheetId: Number(payload.worksheetId),
            rowId: Number(payload.rowId),
            columnId: Number(payload.columnId),
            authorId: userId,
            authorName: actorName,
            body: (typeof payload.body === "string" ? payload.body : "").slice(0, 10000),
            resolved: false,
            createdAt: now(),
            updatedAt: now(),
          };
          comments.set(String(id), comment);
          save(roomId, room, snapshot);
          return json(res, { comment });
        }
        const id = commentMatch[1],
          comment = comments.get(id);
        if (!comment) throw new BridgeError(404, "comment_not_found", "评论不存在");
        if (method === "DELETE") {
          comments.delete(id);
          save(roomId, room, snapshot);
          return json(res, {});
        }
        const next = {
          ...comment,
          ...(typeof payload.body === "string" ? { body: payload.body.slice(0, 10000) } : {}),
          ...(typeof payload.resolved === "boolean" ? { resolved: payload.resolved } : {}),
          updatedAt: now(),
        };
        comments.set(id, next);
        save(roomId, room, snapshot);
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
          label: (typeof payload.label === "string" ? payload.label : "手动版本").slice(0, 200),
          autoSaved: false,
          createdBy: userId,
          actorName: actorName,
          createdAt: now(),
          worksheetCount: snapshot.sheets.length,
          cellCount: snapshot.sheets.reduce((n, w) => n + w.cells.length, 0),
        };
        versions.set(String(meta.id), {
          meta,
          snapshot: snapshot,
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
        restored.workbookRevision = snapshot.workbookRevision;
        restored.driveRevision = snapshot.driveRevision + 1;
        for (const targetSheet of restored.sheets) {
          const current = snapshot.sheets.find((w) => w.id === targetSheet.id);
          targetSheet.revision = Math.max(targetSheet.revision, current?.revision || 0) + 1;
          const cells = new Map(
            current?.cells.map((c) => [`${c.rowId}:${c.columnId}`, c.revision]) || [],
          );
          for (const cell of targetSheet.cells)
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
  function rename(id: string, title: string) {
    const roomId = resolveId(id),
      room = getRoom(roomId);
    const snapshot = loadWorkbookSnapshot(room, workspaceNodeId(roomId));
    snapshot.title = title;
    save(roomId, room, snapshot);
  }
  return { handle, install, close, disconnect, rename };
}
