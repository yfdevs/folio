import { expect, test } from "vite-plus/test";
import { Workbook } from "@zseven-w/sheet-sdk";
import type { SheetWorksheet, SheetCell } from "@folio/core/sheet";
import { createCellPresentationCache } from "../packages/ui/src/pages/sheet/sheet-cell-presentation";
import {
  computeVisualCondFormatBounds,
  buildCellComponentRule,
} from "../packages/ui/src/pages/sheet/sheet-rules";

function context() {
  const sheet: SheetWorksheet = {
    ...Workbook.create({ sheets: [{ name: "test", rows: 10, cols: 3 }] }).toSnapshot().sheets[0],
    nodeId: 9,
    pos: 0,
    revision: 1,
    validations: [
      {
        id: "list",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        type: "list",
        options: ["选项"],
        strict: true,
      },
    ],
    conditionalFormats: [
      buildCellComponentRule({ top: 0, bottom: 0, left: 1, right: 1 }, "progress"),
    ],
  };
  const cells = new Map<string, SheetCell>([
    [
      "0:0",
      {
        rowId: sheet.rows[0].id,
        columnId: sheet.columns[0].id,
        raw: "选项",
        style: {},
        revision: 1,
      },
    ],
  ]);
  const values = { "0:1": { kind: "number" as const, value: 0.5 } };
  return {
    sheet,
    cells,
    values,
    visualBounds: computeVisualCondFormatBounds(sheet.conditionalFormats, cells, values),
    canEdit: true,
    userId: 1,
    role: "edit" as const,
  };
}

test("repeated pointer/input renders reuse presentation results including empty cells", () => {
  const cache = createCellPresentationCache(context());
  const first = cache.get(0, 0);
  expect(first.dropdownRule?.id).toBe("list");
  expect(first.valState.valid).toBe(true);
  for (let frame = 0; frame < 100; frame++) expect(cache.get(0, 0)).toBe(first);
  expect(cache.get(0, 1).visualCond?.component).toEqual({ kind: "progress", value: 0.5 });
  expect(cache.get(8, 2)).toBe(cache.get(8, 2));
});

test("fresh data and permission contexts cannot reuse stale validation or dropdowns", () => {
  const original = context();
  const first = createCellPresentationCache(original).get(0, 0);
  const cells = new Map(original.cells);
  cells.set("0:0", { ...cells.get("0:0")!, raw: "无效选项" });
  const updated = createCellPresentationCache({ ...original, cells }).get(0, 0);
  expect(updated).not.toBe(first);
  expect(updated.valState.valid).toBe(false);
  const readonly = createCellPresentationCache({ ...original, canEdit: false }).get(0, 0);
  expect(readonly.dropdownRule).toBeNull();
});

test("cache remains bounded while scrolling across a large worksheet", () => {
  const cache = createCellPresentationCache(context(), 2);
  const first = cache.get(0, 0);
  const retained = cache.get(0, 1);
  cache.get(0, 2);
  expect(cache.get(0, 1)).toBe(retained);
  expect(cache.get(0, 0)).not.toBe(first);
});
