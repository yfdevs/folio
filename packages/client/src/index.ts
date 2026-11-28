import type {
  Cell,
  CellValue,
  CellWrite,
  ClientOptions,
  RecordsResult,
  RecordValues,
  ValuesResult,
  Workbook,
  Worksheet,
  WriteOptions,
  WriteResult,
} from "./types";
import { createTransport } from "./transport";

export type * from "./types";
export { ClientApiError } from "./transport";

/** No UI/runtime dependencies; call from Node.js or your same-origin browser proxy. */
export function createClient(options: ClientOptions) {
  const request = createTransport(options);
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
        template?: "blank";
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

/** @deprecated Use createClient. Kept for existing external consumers. */
export { createClient as createFolioClient };
/** @deprecated Use ClientApiError. Kept for existing external consumers. */
export { ClientApiError as FolioApiError } from "./transport";
