import { isDeepStrictEqual } from "node:util";
import type {
  SheetSnapshot,
  SheetCellBatch,
  SheetBatchResult,
  SheetCellConflict,
  SheetCellHistoryEntry,
} from "@folio/core/sheet";
import { BridgeError } from "../http/workspace";
import { now } from "./snapshot";
import type { Room } from "./types";

type CellSubmissionContext = {
  room: Room;
  snapshot: SheetSnapshot;
  batch: SheetCellBatch;
  nodeId: number;
  actor: { id: number; name: string };
};

export function submitCells(
  { room, snapshot, batch, nodeId, actor }: CellSubmissionContext,
  commit: (snapshot: SheetSnapshot) => void,
): SheetBatchResult {
  if (!Array.isArray(batch.cells) || batch.cells.length > 100000 || !batch.mutationId)
    throw new BridgeError(400, "invalid_batch", "无效的单元格操作");
  const receipts = room.doc.getMap<SheetBatchResult>("native-receipts");
  const previous = receipts.get(batch.mutationId);
  if (previous) return { ...previous, replayed: true };
  const targetSheet = snapshot.sheets.find((sheet) => sheet.id === batch.worksheetId);
  if (!targetSheet) throw new BridgeError(404, "worksheet_not_found", "工作表不存在，请刷新");
  const applied: SheetBatchResult["cells"] = [],
    conflicts: SheetCellConflict[] = [];
  const index = new Map(targetSheet.cells.map((c) => [`${c.rowId}:${c.columnId}`, c]));
  const history = room.doc.getArray<SheetCellHistoryEntry>("native-history").toArray();
  for (const write of batch.cells) {
    const row = targetSheet.rows.findIndex((r) => r.id === write.rowId),
      col = targetSheet.columns.findIndex((c) => c.id === write.columnId);
    if (row < 0 || col < 0) throw new BridgeError(400, "invalid_cell", "单元格已不存在，请刷新");
    if (write.raw !== undefined && (typeof write.raw !== "string" || write.raw.length > 100000))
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
      worksheetId: targetSheet.id,
      row,
      col,
      prevValue: prev?.raw || "",
      nextValue: next.raw,
      prevFormula: prev?.raw.startsWith("=") ? prev.raw : "",
      nextFormula: next.raw.startsWith("=") ? next.raw : "",
      actorId: actor.id,
      actorName: actor.name,
      createdAt: now(),
    });
  }
  targetSheet.cells = [...index.values()];
  targetSheet.revision++;
  const result: SheetBatchResult = {
    mutationId: batch.mutationId,
    worksheetId: targetSheet.id,
    workbookRevision: snapshot.workbookRevision + 1,
    cells: applied,
    conflicts,
    replayed: false,
  };
  room.doc.transact(() => {
    commit(snapshot);
    receipts.set(batch.mutationId, result);
    if (receipts.size > 500) receipts.delete(receipts.keys().next().value!);
    const log = room.doc.getArray<SheetCellHistoryEntry>("native-history");
    log.delete(0, log.length);
    log.push(history.slice(-3000));
  });
  return result;
}
