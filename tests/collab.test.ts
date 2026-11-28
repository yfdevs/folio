import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import { Workbook } from "@zseven-w/sheet-sdk";
import { address, seed, workbookFrom, type Cell } from "@folio/core/sheet";
test("formula recalculates and XLSX preserves formulas", async () => {
  const doc = new Y.Doc();
  seed(doc);
  doc.getMap<Cell>("cells").set("main:C2", { raw: "12" });
  doc.getMap<Cell>("cells").set("main:D2", { raw: "800" });
  doc.getMap<Cell>("cells").set("main:E2", { raw: "=C2*D2" });
  const wb = workbookFrom(doc);
  assert.equal(wb.sheet("main").getValue("E2"), 9600);
  wb.sheet("main").setCell("C2", "2");
  assert.equal(wb.sheet("main").getValue("E2"), 1600);
  const { workbook } = await Workbook.fromXlsx(wb.toXlsx());
  assert.equal(workbook.sheet(0).getValue("E2"), 1600);
  assert.equal(workbook.sheet(0).getCell("E2").raw, "=C2*D2");
  doc.destroy();
});
test("offline edits to different cells merge; concurrent same-cell edits converge", () => {
  const a = new Y.Doc(),
    b = new Y.Doc();
  seed(a);
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  a.getMap<Cell>("cells").set("main:A10", { raw: "Alice" });
  b.getMap<Cell>("cells").set("main:B10", { raw: "Bob" });
  a.getMap<Cell>("cells").set("main:C10", { raw: "first" });
  b.getMap<Cell>("cells").set("main:C10", { raw: "second" });
  const au = Y.encodeStateAsUpdate(a),
    bu = Y.encodeStateAsUpdate(b);
  Y.applyUpdate(a, bu);
  Y.applyUpdate(b, au);
  assert.deepEqual(a.getMap("cells").toJSON(), b.getMap("cells").toJSON());
  assert.equal(a.getMap<Cell>("cells").get("main:B10")?.raw, "Bob");
  assert.equal(b.getMap<Cell>("cells").get("main:A10")?.raw, "Alice");
  a.destroy();
  b.destroy();
});
test("undo affects own edit and retains remote changes", () => {
  const a = new Y.Doc(),
    b = new Y.Doc();
  seed(a);
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  const undo = new Y.UndoManager(a.getMap("cells"));
  a.getMap<Cell>("cells").set("main:A20", { raw: "local" });
  b.getMap<Cell>("cells").set("main:B20", { raw: "remote" });
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b), "remote");
  undo.undo();
  assert.equal(a.getMap("cells").has("main:A20"), false);
  assert.equal(a.getMap<Cell>("cells").get("main:B20")?.raw, "remote");
  undo.destroy();
  a.destroy();
  b.destroy();
});
test("A1 addressing crosses Z", () => {
  assert.equal(address(0, 26), "AA1");
});

test("empty initialization adds no demo cells and never replaces existing room content", () => {
  const doc = new Y.Doc();
  try {
    seed(doc);
    assert.deepEqual(doc.getMap("sheets").toJSON(), { main: "工作表1" });
    assert.equal(doc.getMap("meta").get("title"), "未命名表格");
    assert.equal(doc.getMap("cells").size, 0);
    doc.getMap("meta").set("title", "我的表格");
    doc.getMap<Cell>("cells").set("main:A1", { raw: "保留数据", style: { bold: true } });
    seed(doc);
    assert.equal(doc.getMap("meta").get("title"), "我的表格");
    assert.deepEqual(doc.getMap<Cell>("cells").get("main:A1"), {
      raw: "保留数据",
      style: { bold: true },
    });
  } finally {
    doc.destroy();
  }
});
