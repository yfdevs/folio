import type { SheetCellStyle, SheetWorksheet } from "@folio/core/sheet";
import { selectionBounds, type SheetSelection } from "@zseven-w/sheet-sdk/grid";

export const FORMAT_PAINTER_CELL_LIMIT = 100_000;
export interface FormatPainterSource {
  rows: number;
  columns: number;
  styles: SheetCellStyle[][];
}

/** Freeze the source styles; painting must never read live target content or copy formulas. */
export function captureFormatPainter(
  sheet: SheetWorksheet,
  selection: SheetSelection,
): FormatPainterSource {
  const bounds = selectionBounds(selection);
  const rows = bounds.bottom - bounds.top + 1,
    columns = bounds.right - bounds.left + 1;
  if (rows * columns > FORMAT_PAINTER_CELL_LIMIT)
    throw new Error("格式刷一次最多复制 100000 个单元格，请缩小源区域");
  const rowIndices = new Map(sheet.rows.map((axis, index) => [axis.id, index]));
  const colIndices = new Map(sheet.columns.map((axis, index) => [axis.id, index]));
  const styles = Array.from({ length: rows }, () =>
    Array.from({ length: columns }, (): SheetCellStyle => ({})),
  );
  for (const cell of sheet.cells) {
    const row = rowIndices.get(cell.rowId),
      col = colIndices.get(cell.columnId);
    if (
      row !== undefined &&
      col !== undefined &&
      row >= bounds.top &&
      row <= bounds.bottom &&
      col >= bounds.left &&
      col <= bounds.right
    )
      styles[row - bounds.top][col - bounds.left] = structuredClone(cell.style ?? {});
  }
  return { rows, columns, styles };
}

/** Tile the source pattern over a target range; clicking once pastes the whole source footprint. */
export function planFormatPainter(
  source: FormatPainterSource,
  target: SheetSelection,
  rowCount: number,
  colCount: number,
) {
  const bounds = selectionBounds(target);
  if (bounds.top === bounds.bottom && bounds.left === bounds.right) {
    bounds.bottom += source.rows - 1;
    bounds.right += source.columns - 1;
  }
  bounds.top = Math.max(0, bounds.top);
  bounds.left = Math.max(0, bounds.left);
  bounds.bottom = Math.min(rowCount - 1, bounds.bottom);
  bounds.right = Math.min(colCount - 1, bounds.right);
  if (
    (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1) >
    FORMAT_PAINTER_CELL_LIMIT
  )
    throw new Error("格式刷一次最多应用 100000 个单元格，请缩小目标区域");
  const edits: { row: number; col: number; style: SheetCellStyle }[] = [];
  for (let row = bounds.top; row <= bounds.bottom; row++)
    for (let col = bounds.left; col <= bounds.right; col++) {
      edits.push({
        row,
        col,
        style: structuredClone(
          source.styles[(row - bounds.top) % source.rows][(col - bounds.left) % source.columns],
        ),
      });
    }
  return {
    edits,
    selection: {
      anchor: { row: bounds.top, col: bounds.left },
      focus: { row: bounds.bottom, col: bounds.right },
    },
  };
}
