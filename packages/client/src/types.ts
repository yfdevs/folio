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

export interface ConnectionOptions {
  baseUrl: string;
  userId?: number;
  name?: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}
export type ClientOptions = ConnectionOptions &
  ({ documentId: string; room?: never } | { room: string; documentId?: never });
