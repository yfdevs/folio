import { randomUUID } from "node:crypto";
import type { SheetSnapshot, SheetWorksheet, SheetCellWrite } from "@folio/core/sheet";

export class PublicApiError extends Error {
  readonly details = {};
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
function invalid(message: string): never {
  throw new PublicApiError(400, "invalid_request", message);
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid("需要 JSON 对象");
  return value as Record<string, unknown>;
}
function integer(value: unknown, fallback: number, min = 0, max = 10000) {
  if (value === undefined || value === null) return fallback;
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < min || number > max)
    return invalid("整数参数超出范围");
  return number;
}
function address(value: unknown) {
  if (typeof value !== "string") return invalid("需要 A1 格式的单元格地址");
  const match = /^([A-Z]{1,4})([1-9]\d{0,4})$/i.exec(value);
  if (!match) return invalid(`无效地址: ${value}`);
  let col = 0;
  for (const c of match[1].toUpperCase()) col = col * 26 + c.charCodeAt(0) - 64;
  return { row: Number(match[2]) - 1, col: col - 1 };
}
function label(row: number, col: number) {
  let letters = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26))
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters + (row + 1);
}
function bounds(sheet: SheetWorksheet, value: unknown) {
  if (typeof value !== "string") return invalid("需要 range，例如 A1:D10");
  const parts = value.split(":");
  if (parts.length > 2) return invalid("range 格式无效");
  const start = address(parts[0]),
    end = address(parts[1] ?? parts[0]);
  if (
    start.row > end.row ||
    start.col > end.col ||
    end.row >= sheet.rows.length ||
    end.col >= sheet.columns.length
  )
    return invalid("范围超出工作表或顺序错误");
  if ((end.row - start.row + 1) * (end.col - start.col + 1) > 100000)
    return invalid("一次最多操作 100000 个单元格");
  return { start, end };
}
function raw(value: unknown) {
  if (value === null) return "";
  if (
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return String(value);
  return invalid("单元格值只支持字符串、有限数字、布尔值或 null");
}
type Route =
  | { response: unknown }
  | { path: string; method: string; data: Record<string, unknown> };

/** Versioned public protocol translated into the same atomic native write path as the UI. */
export function publicApiRoute(
  url: URL,
  method: string,
  data: Record<string, unknown>,
  snapshot: SheetSnapshot,
): Route {
  const tail = url.pathname.replace(/^\/api\/v1\/rooms\/[\w-]+/, "");
  const base = `/api/sheets/${snapshot.nodeId}`;
  const rewrite = (path: string, verb = method, body = data): Route => ({
    path: base + path,
    method: verb,
    data: body,
  });
  if (tail === "/workbook") {
    if (method === "GET") return { response: snapshot };
    if (method === "PATCH") return rewrite("/account-title");
  }
  if (tail === "/worksheets") {
    if (method === "GET")
      return {
        response: {
          worksheets: snapshot.sheets.map(({ cells: _cells, ...meta }) => meta),
          workbookRevision: snapshot.workbookRevision,
        },
      };
    if (method === "POST") return rewrite("/worksheets");
  }
  if (/^\/versions(?:\/\d+\/restore)?$/.test(tail) && ["GET", "POST"].includes(method))
    return rewrite(tail);
  const match = /^\/worksheets\/(\d+)(?:\/(cells|values|records|axes|reset))?$/.exec(tail);
  if (!match) throw new PublicApiError(404, "not_found", "对外接口不存在");
  const sheet = snapshot.sheets.find((s) => s.id === Number(match[1]));
  if (!sheet) throw new PublicApiError(404, "worksheet_not_found", "工作表不存在");
  const resource = match[2];
  if (resource === "reset" && method === "POST") return rewrite(`/worksheets/${sheet.id}/reset`);
  if (!resource) {
    if (method === "GET")
      return { response: { worksheet: sheet, workbookRevision: snapshot.workbookRevision } };
    if (["PATCH", "DELETE"].includes(method)) return rewrite(`/worksheets/${sheet.id}`);
  }
  if (resource === "axes" && method === "POST") return rewrite(`/worksheets/${sheet.id}/axes`);
  const index = new Map(sheet.cells.map((cell) => [`${cell.rowId}:${cell.columnId}`, cell]));
  const get = (row: number, col: number) => {
    const rowId = sheet.rows[row]?.id,
      columnId = sheet.columns[col]?.id;
    if (rowId === undefined || columnId === undefined)
      return invalid("单元格超出工作表范围，请先追加行列");
    return { rowId, columnId, cell: index.get(`${rowId}:${columnId}`) };
  };
  const writes: SheetCellWrite[] = [];
  const seen = new Set<string>();
  const write = (row: number, col: number, input: Record<string, unknown>) => {
    const { rowId, columnId, cell } = get(row, col);
    const key = `${rowId}:${columnId}`;
    if (seen.has(key)) return invalid("同一批次不允许重复单元格地址");
    seen.add(key);
    if (seen.size > 100000) return invalid("一次最多操作 100000 个单元格");
    if (input.raw === undefined && input.stylePatch === undefined)
      return invalid("需要 raw 或 stylePatch");
    writes.push({
      rowId,
      columnId,
      expectedRevision: integer(
        input.expectedRevision,
        cell?.revision ?? 0,
        0,
        Number.MAX_SAFE_INTEGER,
      ),
      ...(input.raw !== undefined ? { raw: raw(input.raw) } : {}),
      ...(input.stylePatch !== undefined ? { stylePatch: object(input.stylePatch) } : {}),
    });
  };
  const finish = (): Route => {
    if (
      data.expectedWorksheetRevision !== undefined &&
      data.expectedWorksheetRevision !== sheet.revision
    )
      throw new PublicApiError(409, "worksheet_conflict", "工作表已变化，请重新读取后提交");
    const mutationId = data.mutationId ?? randomUUID();
    if (typeof mutationId !== "string" || !/^[\w-]{1,128}$/.test(mutationId))
      return invalid("mutationId 必须是 1–128 位字母、数字、下划线或连字符");
    return rewrite("/cells", "POST", {
      worksheetId: sheet.id,
      mutationId,
      cells: writes,
      mergeMode: "auto",
    });
  };
  if ((resource === "cells" || resource === "values") && method === "GET") {
    const range = bounds(sheet, url.searchParams.get("range"));
    const values: string[][] = [],
      revisions: number[][] = [],
      cells: unknown[] = [];
    for (let row = range.start.row; row <= range.end.row; row++) {
      const rowValues: string[] = [],
        rowRevisions: number[] = [];
      for (let col = range.start.col; col <= range.end.col; col++) {
        const { rowId, columnId, cell } = get(row, col);
        rowValues.push(cell?.raw ?? "");
        rowRevisions.push(cell?.revision ?? 0);
        if (resource === "cells")
          cells.push({
            address: label(row, col),
            rowId,
            columnId,
            raw: cell?.raw ?? "",
            revision: cell?.revision ?? 0,
            style: cell?.style ?? {},
          });
      }
      values.push(rowValues);
      revisions.push(rowRevisions);
    }
    return {
      response: {
        worksheetId: sheet.id,
        worksheetRevision: sheet.revision,
        workbookRevision: snapshot.workbookRevision,
        range: `${label(range.start.row, range.start.col)}:${label(range.end.row, range.end.col)}`,
        ...(resource === "values" ? { values, revisions } : { cells }),
      },
    };
  }
  if (resource === "cells" && method === "PATCH") {
    if (!Array.isArray(data.cells)) return invalid("cells 必须是数组");
    for (const item of data.cells) {
      const input = object(item),
        point = address(input.address);
      write(point.row, point.col, input);
    }
    return finish();
  }
  if (resource === "cells" && method === "DELETE") {
    const range = bounds(sheet, data.range);
    for (let row = range.start.row; row <= range.end.row; row++)
      for (let col = range.start.col; col <= range.end.col; col++) write(row, col, { raw: "" });
    return finish();
  }
  if (resource === "values" && method === "PUT") {
    const start = address(data.start ?? "A1");
    if (
      !Array.isArray(data.values) ||
      !data.values.length ||
      !Array.isArray(data.values[0]) ||
      !data.values[0].length
    )
      return invalid("values 必须是非空二维数组");
    const width = data.values[0].length;
    data.values.forEach((items, row) => {
      if (!Array.isArray(items) || items.length !== width)
        return invalid("二维数组各行长度必须一致");
      items.forEach((value, col) => write(start.row + row, start.col + col, { raw: value }));
    });
    return finish();
  }
  if (resource === "records") {
    const headerRow =
      integer(
        method === "GET" ? url.searchParams.get("headerRow") : data.headerRow,
        1,
        1,
        sheet.rows.length,
      ) - 1;
    const headers = sheet.columns
      .map((_, col) => ({ name: get(headerRow, col).cell?.raw.trim() ?? "", col }))
      .filter((h) => h.name);
    if (!headers.length || new Set(headers.map((h) => h.name)).size !== headers.length)
      return invalid("表头不能为空且不能有重复列名");
    const rowPositions = new Map(sheet.rows.map((axis, row) => [axis.id, row]));
    const headerColumns = new Set(headers.map((h) => sheet.columns[h.col].id));
    const populatedRows = [
      ...new Set(
        sheet.cells
          .filter((cell) => cell.raw !== "" && headerColumns.has(cell.columnId))
          .map((cell) => rowPositions.get(cell.rowId))
          .filter((row): row is number => row !== undefined && row > headerRow),
      ),
    ].sort((a, b) => a - b);
    if (method === "GET") {
      const offset = integer(url.searchParams.get("offset"), 0),
        limit = integer(url.searchParams.get("limit"), 100, 1, 1000);
      const rows = [];
      for (const row of populatedRows.slice(offset, offset + limit)) {
        const values = Object.fromEntries(
          headers.map((h) => [h.name, get(row, h.col).cell?.raw ?? ""]),
        );
        if (Object.values(values).every((value) => value === "")) continue;
        rows.push({ rowNumber: row + 1, rowId: sheet.rows[row].id, values });
      }
      return {
        response: {
          records: rows,
          total: populatedRows.length,
          offset,
          limit,
          headers: headers.map((h) => h.name),
          worksheetRevision: sheet.revision,
          workbookRevision: snapshot.workbookRevision,
        },
      };
    }
    if (method === "POST" || method === "PATCH") {
      if (!Array.isArray(data.records) || !data.records.length)
        return invalid("records 必须是非空数组");
      const lastRow = populatedRows.at(-1) ?? headerRow;
      data.records.forEach((item, index) => {
        const input = object(item);
        const row =
          method === "POST"
            ? lastRow + index + 1
            : integer(input.rowNumber, 0, headerRow + 2, sheet.rows.length) - 1;
        const values = object(method === "POST" ? input : input.values);
        if (!Object.keys(values).length) return invalid("记录不能是空对象");
        for (const [name, value] of Object.entries(values)) {
          const header = headers.find((h) => h.name === name);
          if (!header) return invalid(`未知表头: ${name}`);
          write(row, header.col, { raw: value });
        }
      });
      return finish();
    }
    if (method === "DELETE") {
      if (!Array.isArray(data.rowNumbers) || !data.rowNumbers.length)
        return invalid("rowNumbers 必须是非空数组");
      for (const rowNumber of data.rowNumbers) {
        const row = integer(rowNumber, 0, headerRow + 2, sheet.rows.length) - 1;
        for (const header of headers) write(row, header.col, { raw: "" });
      }
      return finish();
    }
  }
  throw new PublicApiError(405, "method_not_allowed", "此接口不支持该请求方法");
}
