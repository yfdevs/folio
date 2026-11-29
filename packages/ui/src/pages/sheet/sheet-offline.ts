import { ApiError, type SheetCell, type SheetSnapshot } from "../../lib/api";
import type { SheetOfflineDelta } from "../../lib/offline-collab";

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (err instanceof ApiError) return false;
  if (err instanceof TypeError) return true;
  return /Failed to fetch|NetworkError|Load failed|fetch failed|ERR_INTERNET_DISCONNECTED/i.test(
    String(err),
  );
}

export function overlaySheetOfflineDelta(
  snapshot: SheetSnapshot,
  delta: SheetOfflineDelta,
): SheetSnapshot {
  if (!delta.edits.length) return snapshot;
  let changed = false;
  const nextSheets = snapshot.sheets.map((ws) => {
    const wsEdits = delta.edits.filter((e) => (e.worksheetId ?? delta.worksheetId) === ws.id);
    if (wsEdits.length === 0) return ws;
    const byKey = new Map<string, SheetCell>();
    for (const c of ws.cells) byKey.set(`${c.rowId}:${c.columnId}`, c);
    let wsChanged = false;
    for (const edit of wsEdits) {
      const rowId = edit.rowId ?? ws.rows[edit.row]?.id;
      const columnId = edit.columnId ?? ws.columns[edit.col]?.id;
      if (!rowId || !columnId) continue;
      const key = `${rowId}:${columnId}`;
      const prev = byKey.get(key);
      const raw = edit.formatOnly ? (prev?.raw ?? edit.raw) : edit.raw;
      const style = edit.style ?? prev?.style ?? {};
      if (
        prev &&
        prev.raw === raw &&
        (edit.style === undefined || JSON.stringify(prev.style ?? {}) === JSON.stringify(style))
      )
        continue;
      byKey.set(key, {
        rowId,
        columnId,
        raw,
        style,
        revision: prev?.revision ?? edit.expectedRevision ?? delta.baseRevision ?? 0,
      });
      wsChanged = true;
    }
    if (!wsChanged) return ws;
    changed = true;
    return { ...ws, cells: [...byKey.values()] };
  });
  return changed ? { ...snapshot, sheets: nextSheets } : snapshot;
}
