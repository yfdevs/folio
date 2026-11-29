import { expect, test } from "vite-plus/test";
import type { SheetWorksheet } from "@folio/core/sheet";
import {
  captureFormatPainter,
  planFormatPainter,
} from "../packages/ui/src/pages/sheet/sheet-format-painter";

const range = (r: number, c: number, r2 = r, c2 = c) => ({
  anchor: { row: r, col: c },
  focus: { row: r2, col: c2 },
});
const sheet: SheetWorksheet = {
  id: 1,
  nodeId: 1,
  title: "Test",
  pos: 0,
  revision: 0,
  frozenRows: 0,
  frozenCols: 0,
  merges: [],
  filter: {},
  rows: [
    { id: 12, pos: 0 },
    { id: 11, pos: 1 },
  ],
  columns: [
    { id: 22, pos: 0 },
    { id: 21, pos: 1 },
  ],
  cells: [
    { rowId: 12, columnId: 22, raw: "=1+2", style: { bold: true }, revision: 0 },
    { rowId: 11, columnId: 21, raw: "text", style: { italic: true }, revision: 0 },
  ],
};

test("captures reordered IDs and empty cells, freezes styles and never copies content", () => {
  const input = structuredClone(sheet);
  const source = captureFormatPainter(input, range(1, 1, 0, 0));
  input.cells[0].style!.bold = false;
  expect(source.styles).toEqual([
    [{ bold: true }, {}],
    [{}, { italic: true }],
  ]);
  const plan = planFormatPainter(source, range(0, 0), 2, 2);
  expect(plan.edits).toHaveLength(4);
  expect(plan.edits[0]).toEqual({ row: 0, col: 0, style: { bold: true } });
  expect(plan.edits.every((edit) => !("raw" in edit))).toBe(true);
});

test("tiles a source across reversed ranges and clips a single click at sheet edges", () => {
  const source = captureFormatPainter(sheet, range(0, 0, 0, 1));
  const plan = planFormatPainter(source, range(2, 3, 1, 0), 4, 5);
  expect(plan.edits.map((edit) => edit.style)).toEqual([
    { bold: true },
    {},
    { bold: true },
    {},
    { bold: true },
    {},
    { bold: true },
    {},
  ]);
  expect(plan.selection).toEqual(range(1, 0, 2, 3));
  expect(planFormatPainter(source, range(3, 4), 4, 5).edits).toHaveLength(1);
  expect(() => planFormatPainter(source, range(0, 0, 999, 999), 1000, 1000)).toThrow("100000");
});
