export type CellValue = string | number | boolean | null;
export type RecordValues = Record<string, CellValue>;
export interface Cell {
  address: string;
  rowId: number;
  columnId: number;
  raw: string;
  revision: number;
  style: Record<string, unknown>;
}
export interface Worksheet {
  id: number;
  title: string;
  revision: number;
  rows: { id: number }[];
  columns: { id: number }[];
  cells: Omit<Cell, "address">[];
}
export interface Workbook {
  nodeId: number;
  title: string;
  workbookRevision: number;
  sheets: Worksheet[];
}
export interface WriteResult {
  mutationId: string;
  workbookRevision: number;
  cells: Omit<Cell, "address">[];
  conflicts: {
    rowId: number;
    columnId: number;
    currentRaw: string;
    currentRevision: number;
    attemptedRaw?: string;
    reason: string;
  }[];
}
export interface WriteOptions {
  mutationId?: string;
  expectedWorksheetRevision?: number;
}
export interface CellWrite {
  address: string;
  raw?: CellValue;
  stylePatch?: Record<string, unknown>;
  expectedRevision?: number;
}
export interface ValuesResult {
  worksheetId: number;
  worksheetRevision: number;
  workbookRevision: number;
  range: string;
  values: string[][];
  revisions: number[][];
}
export interface RecordsResult {
  records: { rowNumber: number; rowId: number; values: Record<string, string> }[];
  total: number;
  offset: number;
  limit: number;
  headers: string[];
  worksheetRevision: number;
  workbookRevision: number;
}
export class FolioApiError extends Error {
  constructor(
    public status: number,
    public payload: { error?: string; message?: string },
  ) {
    super(payload.message ?? `Folio 接口请求失败 (${status})`);
  }
}

/** No UI/runtime dependencies; call from Node.js or your same-origin browser proxy. */
export function createFolioClient(options: {
  baseUrl: string;
  room: string;
  userId?: number;
  name?: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}) {
  if (!/^[\w-]{1,64}$/.test(options.room)) throw new Error("无效的 room");
  const root = options.baseUrl.replace(/\/$/, "") + `/api/v1/rooms/${options.room}`;
  const transport = options.fetch ?? globalThis.fetch;
  async function request<T>(path: string, method = "GET", data?: unknown): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Folio-User-Id": String(options.userId ?? 1),
        "X-Folio-Name": encodeURIComponent(options.name ?? "程序调用"),
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 30000),
    };
    if (method !== "GET" && data !== undefined) init.body = JSON.stringify(data);
    const response = await transport(root + path, init);
    const result = await response.json();
    if (!response.ok) throw new FolioApiError(response.status, result);
    return result as T;
  }
  const sheet = (id: number) => `/worksheets/${id}`;
  const batch = (writes: WriteOptions = {}) => ({
    ...writes,
    mutationId: writes.mutationId ?? crypto.randomUUID(),
  });
  return {
    getWorkbook: () => request<Workbook>("/workbook"),
    updateWorkbook: (title: string, expectedTitle?: string) =>
      request<{ title: string }>("/workbook", "PATCH", { title, expectedTitle }),
    listWorksheets: () =>
      request<{ worksheets: Omit<Worksheet, "cells">[]; workbookRevision: number }>("/worksheets"),
    getWorksheet: (id: number) =>
      request<{ worksheet: Worksheet; workbookRevision: number }>(sheet(id)),
    createWorksheet: (title: string) =>
      request<{ worksheet: Worksheet; workbookRevision: number }>("/worksheets", "POST", { title }),
    updateWorksheet: (
      id: number,
      patch: {
        title?: string;
        expectedRevision?: number;
        frozenRows?: number;
        frozenCols?: number;
      },
    ) => request<{ worksheet: Worksheet; workbookRevision: number }>(sheet(id), "PATCH", patch),
    resetWorksheet: (
      id: number,
      options: {
        expectedRevision: number;
        rowCount?: number;
        columnCount?: number;
        template?: "blank" | "showcase";
      },
    ) =>
      request<{ worksheet: Worksheet; workbookRevision: number }>(
        `${sheet(id)}/reset`,
        "POST",
        options,
      ),
    deleteWorksheet: (id: number) => request<{ workbookRevision: number }>(sheet(id), "DELETE"),
    readCells: (id: number, range: string) =>
      request<{ cells: Cell[]; worksheetRevision: number; workbookRevision: number }>(
        `${sheet(id)}/cells?range=${encodeURIComponent(range)}`,
      ),
    writeCells: (id: number, cells: CellWrite[], writes?: WriteOptions) =>
      request<WriteResult>(`${sheet(id)}/cells`, "PATCH", { cells, ...batch(writes) }),
    readValues: (id: number, range: string) =>
      request<ValuesResult>(`${sheet(id)}/values?range=${encodeURIComponent(range)}`),
    writeValues: (id: number, start: string, values: CellValue[][], writes?: WriteOptions) =>
      request<WriteResult>(`${sheet(id)}/values`, "PUT", { start, values, ...batch(writes) }),
    clearRange: (id: number, range: string, writes?: WriteOptions) =>
      request<WriteResult>(`${sheet(id)}/cells`, "DELETE", { range, ...batch(writes) }),
    listRecords: (
      id: number,
      paging: { headerRow?: number; offset?: number; limit?: number } = {},
    ) => {
      const params = new URLSearchParams(
        Object.entries(paging).map(([key, value]) => [key, String(value)]),
      );
      return request<RecordsResult>(`${sheet(id)}/records?${params}`);
    },
    appendRecords: (
      id: number,
      records: RecordValues[],
      writes?: WriteOptions & { headerRow?: number },
    ) => request<WriteResult>(`${sheet(id)}/records`, "POST", { records, ...batch(writes) }),
    updateRecords: (
      id: number,
      records: { rowNumber: number; values: RecordValues }[],
      writes?: WriteOptions & { headerRow?: number },
    ) => request<WriteResult>(`${sheet(id)}/records`, "PATCH", { records, ...batch(writes) }),
    deleteRecords: (
      id: number,
      rowNumbers: number[],
      writes?: WriteOptions & { headerRow?: number },
    ) => request<WriteResult>(`${sheet(id)}/records`, "DELETE", { rowNumbers, ...batch(writes) }),
    updateAxes: (
      id: number,
      operation: {
        op: "insert_row" | "insert_col" | "delete_row" | "delete_col" | "resize_row" | "resize_col";
        index: number;
        count?: number;
        size?: number;
        expectedRevision?: number;
      },
    ) =>
      request<{ worksheet: Worksheet; workbookRevision: number; backupVersionId?: number }>(
        `${sheet(id)}/axes`,
        "POST",
        operation,
      ),
    listVersions: () =>
      request<{ versions: { id: number; label: string; createdAt: string }[] }>("/versions"),
    createVersion: (label: string) =>
      request<{ version: { id: number; label: string } }>("/versions", "POST", { label }),
    restoreVersion: (id: number) => request<Workbook>(`/versions/${id}/restore`, "POST", {}),
  };
}
