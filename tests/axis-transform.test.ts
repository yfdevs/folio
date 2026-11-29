import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import {
  rewriteAxisFormula,
  moveAxisRange,
  type AxisChange,
} from "../packages/sdk/src/workspace/axis-transform";
const target = { id: 1, title: "Sheet1" };
test("structural references track absolute, ranged, whole-axis and cross-sheet addresses without changing strings", () => {
  const insert: AxisChange = { axis: "row", kind: "insert", index: 1, count: 2 };
  assert.equal(rewriteAxisFormula("=$A$2+A1", 1, target, insert), "=($A$4+A1)");
  assert.equal(rewriteAxisFormula("=SUM(A1:A5)", 1, target, insert), "=SUM(A1:A7)");
  assert.equal(rewriteAxisFormula("=SUM($A$2:$B$5)", 1, target, insert), "=SUM($A$4:$B$7)");
  assert.equal(
    rewriteAxisFormula("=SUM($A:$C,Sheet1!1:5)", 1, target, insert),
    "=SUM($A:$C,Sheet1!1:7)",
  );
  assert.equal(
    rewriteAxisFormula("=Sheet1!B2+Other!B2", 2, target, insert),
    "=(Sheet1!B4+Other!B2)",
  );
  assert.equal(rewriteAxisFormula('=CONCAT("A2",A2)', 1, target, insert), '=CONCAT("A2",A4)');
  assert.equal(rewriteAxisFormula("=SUM(A2:A5)", 2, target, insert), "=SUM(A2:A5)");
  assert.equal(
    rewriteAxisFormula("='Sales 2026'!A2", 2, { id: 1, title: "Sales 2026" }, insert),
    "='Sales 2026'!A4",
  );
  const deleted: AxisChange = { axis: "row", kind: "delete", index: 1, count: 2 };
  assert.equal(rewriteAxisFormula("=A2+A5", 1, target, deleted), "=(#REF!+A3)");
  assert.equal(rewriteAxisFormula("=SUM(A2:A3)", 1, target, deleted), "=SUM(#REF!)");
  assert.equal(rewriteAxisFormula("=SUM(A1:A5)", 1, target, deleted), "=SUM(A1:A3)");
  assert.equal(rewriteAxisFormula("=SUM(A5:A2)", 1, target, deleted), "=SUM(A3:A2)");
  assert.equal(
    rewriteAxisFormula("=SUM($B:$D)", 1, target, {
      axis: "col",
      kind: "delete",
      index: 1,
      count: 1,
    }),
    "=SUM($B:$C)",
  );
  assert.equal(
    rewriteAxisFormula('=IF(A5>0,"A5",#REF!)', 1, target, deleted),
    '=IF((A3>0),"A5",#REF!)',
  );
  assert.equal(moveAxisRange(1, 2, deleted), null);
});
