import { FenwickVirtualizer } from "@zseven-w/render-gpu";

export const DEFAULT_COL_WIDTH = 105;
export const DEFAULT_ROW_HEIGHT = 27;
export const ROW_HEADER_WIDTH = 64;
export const COL_HEADER_HEIGHT = 24;
const VIRTUALIZE_ROW_THRESHOLD = 80;
const VIRTUAL_ROW_OVERSCAN = 10;

export interface SheetVirtualRowWindow {
  frozen: number[];
  virtual: number[];
  topSpacer: number;
  bottomSpacer: number;
  virtualized: boolean;
}

export function buildSheetRowFenwick(
  scrollableRows: readonly number[],
  rowHeights: readonly number[],
): FenwickVirtualizer {
  const fenwick = new FenwickVirtualizer(scrollableRows.length, DEFAULT_ROW_HEIGHT);
  for (let i = 0; i < scrollableRows.length; i++) {
    const h = rowHeights[scrollableRows[i]] ?? DEFAULT_ROW_HEIGHT;
    if (h !== DEFAULT_ROW_HEIGHT) fenwick.setSize(i, h);
  }
  return fenwick;
}

export function computeSheetVirtualWindow(
  visibleRows: readonly number[],
  rowHeights: readonly number[],
  frozenRows: number,
  scrollTop: number,
  viewportHeight: number,
  overscan = VIRTUAL_ROW_OVERSCAN,
  fenwick?: FenwickVirtualizer,
): SheetVirtualRowWindow {
  const frozen: number[] = [];
  const scrollable: number[] = [];
  let frozenHeight = COL_HEADER_HEIGHT;
  for (const rowIdx of visibleRows) {
    if (rowIdx < frozenRows) {
      frozen.push(rowIdx);
      frozenHeight += rowHeights[rowIdx] ?? DEFAULT_ROW_HEIGHT;
    } else {
      scrollable.push(rowIdx);
    }
  }
  if (viewportHeight <= 0 || scrollable.length <= VIRTUALIZE_ROW_THRESHOLD) {
    return { frozen, virtual: scrollable, topSpacer: 0, bottomSpacer: 0, virtualized: false };
  }
  const tree = fenwick ?? buildSheetRowFenwick(scrollable, rowHeights);
  const effectiveViewport = Math.max(200, viewportHeight - frozenHeight);
  const range = tree.visibleRange(Math.max(0, scrollTop), effectiveViewport, overscan);
  const virtual = range.end >= range.start ? scrollable.slice(range.start, range.end + 1) : [];
  return {
    frozen,
    virtual,
    topSpacer: range.startOffset,
    bottomSpacer: Math.max(0, range.totalSize - range.endOffset),
    virtualized: true,
  };
}
