export interface SheetVersionMeta {
  id: number;
  sheetId: number;
  label: string;
  autoSaved: boolean;
  createdBy: number;
  actorName: string;
  createdAt: string;
  worksheetCount: number;
  cellCount: number;
}

export interface SheetCellHistoryEntry {
  id: number;
  sheetId: number;
  worksheetId: number;
  row: number;
  col: number;
  prevValue: string;
  nextValue: string;
  prevFormula: string;
  nextFormula: string;
  actorId: number;
  actorName: string;
  createdAt: string;
}

export interface SheetDefinedNameRecord {
  name: string;
  ref: string;
  sheetId?: number;
  comment?: string;
}
