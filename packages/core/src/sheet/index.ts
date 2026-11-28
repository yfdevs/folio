export type {
  SheetBorders,
  SheetNumFmt,
  SheetCellStyle,
  SheetMerge,
  SheetColumnFilter,
  SheetSortRule,
  SheetFilterConfig,
  SheetAxis,
  SheetCell,
  SheetDataValidation,
  SheetCondFormatOp,
  SheetConditionalFormat,
  SheetProtectedRange,
  SheetComment,
  SheetChartType,
  SheetChart,
  SheetPivotAgg,
  SheetPivotSort,
  SheetPivotValue,
  SheetPivotTable,
  SheetSparklineType,
  SheetSparkline,
  SheetOutlineGroup,
  SheetWorksheet,
  SheetSnapshot,
  SheetStylePatch,
  SheetCellWrite,
  SheetCellBatch,
  SheetCellRevision,
  SheetCellConflict,
  SheetBatchResult,
  SheetMergeOp,
  WorksheetPatch,
  SheetAxisOp,
  ImportedSheetCell,
  ImportedWorksheet,
} from "./contracts";
export type { SheetVersionMeta, SheetCellHistoryEntry, SheetDefinedNameRecord } from "./history";
import * as Y from "yjs";
import { Workbook, type SheetCellStyle } from "@zseven-w/sheet-sdk";
export type Cell = { raw: string; style?: SheetCellStyle };
export const address = (r: number, c: number): string => {
  let s = "";
  for (let n = c + 1; n; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s + (r + 1);
};
export function workbookFrom(doc: Y.Doc) {
  const sheets = [...doc.getMap<string>("sheets").entries()].sort(([a], [b]) => a.localeCompare(b));
  const wb = Workbook.create({
    sheets: (sheets.length ? sheets : [["main", "工作表1"]]).map(([id]) => ({
      name: id,
      rows: 100,
      cols: 26,
    })),
  });
  for (const [key, cell] of doc.getMap<Cell>("cells")) {
    const [id, a1] = key.split(":");
    if (wb.listSheets().includes(id)) wb.sheet(id).setCell(a1, cell.raw, cell.style);
  }
  return wb;
}
/** Initialize an empty legacy-format room without replacing existing content. */
export function seed(doc: Y.Doc) {
  if (doc.getMap("sheets").size) return;
  doc.transact(() => {
    doc.getMap("sheets").set("main", "工作表1");
    doc.getMap("meta").set("title", "未命名表格");
  }, "seed");
}
