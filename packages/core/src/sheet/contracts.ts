export interface SheetBorders {
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
  left?: boolean;
  color?: string;
}

export type SheetNumFmt =
  | ""
  | "general"
  | "currency"
  | "percent"
  | "decimal2"
  | "decimal1"
  | "integer"
  | "date"
  | (string & {});

export interface SheetCellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bg?: string;
  align?: "left" | "center" | "right" | "";
  valign?: "top" | "middle" | "bottom" | "";
  wrap?: boolean;
  borders?: SheetBorders;
  numFmt?: SheetNumFmt;
}

export interface SheetMerge {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export interface SheetColumnFilter {
  query?: string;
  values?: string[];
}

export interface SheetSortRule {
  col: number;
  ascending: boolean;
}

export interface SheetFilterConfig {
  enabled?: boolean;
  headerRow?: number;
  rules?: Record<string, SheetColumnFilter>;
  sort?: SheetSortRule;
}

export interface SheetAxis {
  id: number;
  pos: number;
  size?: number;
}

export interface SheetCell {
  rowId: number;
  columnId: number;
  raw: string;
  style?: SheetCellStyle;
  revision: number;
}

export interface SheetDataValidation {
  id: string;
  top: number;
  left: number;
  bottom: number;
  right: number;
  type: "list" | "number" | "date";
  options?: string[];
  optionColors?: Record<string, string>;
  /** Multiple selections are stored as newline-separated option labels in cell.raw. */
  multiple?: boolean;
  showColors?: boolean;
  min?: string;
  max?: string;
  strict: boolean;
  hint?: string;
}

export type SheetCondFormatOp =
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "eq"
  | "neq"
  | "between"
  | "contains"
  | "empty"
  | "not_empty";

export interface SheetConditionalFormat {
  id: string;
  top: number;
  left: number;
  bottom: number;
  right: number;
  op: SheetCondFormatOp;
  value1?: string;
  value2?: string;
  bg?: string;
  color?: string;
  bold?: boolean;
}

export interface SheetProtectedRange {
  id: string;
  top: number;
  left: number;
  bottom: number;
  right: number;
  description?: string;
  allowedUserIds?: number[];
}

export interface SheetComment {
  id: number;
  nodeId: number;
  worksheetId: number;
  rowId: number;
  columnId: number;
  authorId: number;
  authorName: string;
  body: string;
  resolved: boolean;
  resolvedBy?: number;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type SheetChartType = "column" | "bar" | "line" | "area" | "pie";

export interface SheetChart {
  id: string;
  title: string;
  type: SheetChartType;
  top: number;
  left: number;
  bottom: number;
  right: number;
  headerRow: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  showLegend: boolean;
  showValues?: boolean;
}

export type SheetPivotAgg = "sum" | "count" | "avg" | "min" | "max";
export type SheetPivotSort = "" | "label_asc" | "label_desc" | "value_desc" | "value_asc";

export interface SheetPivotValue {
  col: number;
  agg: SheetPivotAgg;
}

export interface SheetPivotTable {
  id: string;
  title: string;
  sourceSheetId?: number;
  top: number;
  left: number;
  bottom: number;
  right: number;
  rowFields: number[];
  colField?: number;
  values: SheetPivotValue[];
  showRowTotals: boolean;
  showColTotals: boolean;
  sortBy?: SheetPivotSort;
  destRow?: number;
  destCol?: number;
}

export type SheetSparklineType = "line" | "bar" | "winloss";

export interface SheetSparkline {
  id: string;
  row: number;
  col: number;
  sourceTop: number;
  sourceLeft: number;
  sourceBottom: number;
  sourceRight: number;
  type: SheetSparklineType;
  color?: string;
  negativeColor?: string;
  showMarkers?: boolean;
}

export interface SheetOutlineGroup {
  id: string;
  axis: "row" | "col";
  start: number;
  end: number;
  collapsed?: boolean;
}

export interface SheetWorksheet {
  id: number;
  nodeId: number;
  title: string;
  pos: number;
  frozenRows: number;
  frozenCols: number;
  merges: SheetMerge[];
  filter: SheetFilterConfig;
  validations?: SheetDataValidation[];
  conditionalFormats?: SheetConditionalFormat[];
  protectedRanges?: SheetProtectedRange[];
  charts?: SheetChart[];
  pivotTables?: SheetPivotTable[];
  sparklines?: SheetSparkline[];
  outlineGroups?: SheetOutlineGroup[];
  revision: number;
  rows: SheetAxis[];
  columns: SheetAxis[];
  cells: SheetCell[];
}

export interface SheetSnapshot {
  nodeId: number;
  workspaceId: number;
  parentId: number | null;
  title: string;
  role: "view" | "edit" | "manage";
  creatorId: number;
  creatorName: string;
  driveRevision: number;
  workbookRevision: number;
  sheets: SheetWorksheet[];
  updatedAt: string;
}

export interface SheetStylePatch {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bg?: string;
  align?: "" | "left" | "center" | "right";
  valign?: "" | "top" | "middle" | "bottom";
  wrap?: boolean;
  borders?: SheetBorders;
  clearBorders?: boolean;
  numFmt?: SheetNumFmt;
}

export interface SheetCellWrite {
  rowId: number;
  columnId: number;
  expectedRevision: number;
  raw?: string;
  style?: SheetCellStyle;
  stylePatch?: SheetStylePatch;
}

export interface SheetCellBatch {
  mutationId: string;
  worksheetId: number;
  mergeMode?: "strict" | "auto";
  cells: SheetCellWrite[];
}

export interface SheetCellRevision {
  rowId: number;
  columnId: number;
  revision: number;
  raw?: string;
  style?: SheetCellStyle;
  merged?: boolean;
}

export interface SheetCellConflict {
  rowId: number;
  columnId: number;
  row: number;
  col: number;
  expectedRevision: number;
  currentRevision: number;
  currentRaw: string;
  currentStyle?: SheetCellStyle;
  attemptedRaw?: string;
  attemptedStyle?: SheetCellStyle;
  attemptedStylePatch?: SheetStylePatch;
  conflictingFields?: string[];
  reason: "value_conflict" | "style_conflict" | "merge_slave_conflict";
  updatedBy?: number;
  updatedByName?: string;
  mergeRect?: SheetMerge;
  anchorRowId?: number;
  anchorColumnId?: number;
  anchorRaw?: string;
  anchorRevision?: number;
}

export interface SheetBatchResult {
  mutationId: string;
  worksheetId: number;
  workbookRevision: number;
  cells: SheetCellRevision[];
  conflicts?: SheetCellConflict[];
  mergedCount?: number;
  replayed: boolean;
}

export interface SheetMergeOp {
  op: "merge" | "unmerge";
  rect: SheetMerge;
  force?: boolean;
  expectedMerges?: SheetMerge[];
}

export interface WorksheetPatch {
  title?: string;
  pos?: number;
  frozenRows?: number;
  frozenCols?: number;
  merges?: SheetMerge[];
  mergeOp?: SheetMergeOp;
  filter?: SheetFilterConfig;
  validations?: SheetDataValidation[];
  conditionalFormats?: SheetConditionalFormat[];
  protectedRanges?: SheetProtectedRange[];
  charts?: SheetChart[];
  pivotTables?: SheetPivotTable[];
  sparklines?: SheetSparkline[];
  outlineGroups?: SheetOutlineGroup[];
  expectedRevision?: number;
}

export interface SheetAxisOp {
  op: "insert_row" | "delete_row" | "resize_row" | "insert_col" | "delete_col" | "resize_col";
  index: number;
  count?: number;
  size?: number;
  expectedRevision?: number;
}

export interface ImportedSheetCell {
  row: number;
  col: number;
  raw: string;
  style?: SheetCellStyle;
}

export interface ImportedWorksheet {
  title: string;
  rows: number;
  cols: number;
  frozenRows?: number;
  frozenCols?: number;
  merges?: SheetMerge[];
  cells: ImportedSheetCell[];
}
