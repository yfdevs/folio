import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import {
  computeSheetSelectionStats,
  type SheetEvalLike,
} from "../packages/ui/src/pages/sheet/sheet-selection-stats";
import {
  buildSelectionStatsIndex,
  indexedSelectionStats,
} from "../packages/ui/src/pages/sheet/selection-stats-index";

test("indexed selection statistics match evaluated cells, empty cells and subranges", () => {
  const evaluated: Record<string, SheetEvalLike> = {
    "0:0": { kind: "number", value: 0.1 },
    "0:1": { kind: "number", value: 0.2 },
    "1:0": { kind: "number", value: -5 },
    "1:1": { kind: "error" },
    "2:0": { kind: "string", value: "" },
    "2:1": { kind: "string", value: "text" },
    "3:0": { kind: "empty" },
  };
  const cells = new Map([
    ["2:0", { raw: '=""' }],
    ["3:0", { raw: "" }],
    ["3:1", { raw: "uncomputed" }],
  ]);
  const index = buildSelectionStatsIndex(evaluated, cells);
  for (const bounds of [
    { top: 0, left: 0, bottom: 3, right: 1 },
    { top: 1, left: 0, bottom: 2, right: 1 },
    { top: 3, left: 0, bottom: 3, right: 1 },
    { top: 0, left: 0, bottom: 0, right: 0 },
  ]) {
    assert.deepEqual(
      indexedSelectionStats(bounds, index),
      computeSheetSelectionStats(bounds, evaluated, (r, c) => cells.get(`${r}:${c}`)?.raw),
    );
  }
  const huge = indexedSelectionStats({ top: 0, left: 0, bottom: 9999, right: 9999 }, index);
  assert.equal(huge?.totalCells, 100000000);
  assert.equal(huge?.numericCount, 3);
  assert.equal(huge?.sum, -4.7);
});
