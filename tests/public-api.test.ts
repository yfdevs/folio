import { createApp } from "../apps/server/src/app";
import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import * as Y from "yjs";
import { createWorkspaceApi } from "../apps/server/src/workspace/api";
import { createClient, ClientApiError } from "../packages/client/src/index";
import type { SheetSnapshot } from "@folio/ui/types";

test("public v1: ranges, records, partial conflicts, receipts, versions and room isolation", async () => {
  const rooms = new Map<string, { doc: Y.Doc }>();
  const bridge = createWorkspaceApi((id) => {
    if (!rooms.has(id)) rooms.set(id, { doc: new Y.Doc() });
    return rooms.get(id)!;
  });
  const server = createServer(createApp({ projectRoot: process.cwd(), workspace: bridge }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const api = createClient({ baseUrl, room: "public-test", userId: 42, name: "业务程序" });
  try {
    const created = await api.createWorksheet("订单");
    const id = created.worksheet.id;
    assert.deepEqual(
      (
        await api.writeValues(id, "A1", [
          ["订单号", "金额"],
          ["A001", 100],
        ])
      ).conflicts,
      [],
    );
    assert.deepEqual((await api.readValues(id, "A1:B2")).values, [
      ["订单号", "金额"],
      ["A001", "100"],
    ]);
    const records = await api.listRecords(id, { limit: 1 });
    assert.equal(records.total, 1);
    assert.deepEqual(records.records[0].values, { 订单号: "A001", 金额: "100" });
    const appended = await api.appendRecords(id, [{ 订单号: "A002", 金额: 200 }], {
      mutationId: "append-once",
    });
    assert.deepEqual(appended.conflicts, []);
    await api.appendRecords(id, [{ 订单号: "A002", 金额: 200 }], { mutationId: "append-once" });
    assert.equal((await api.listRecords(id)).total, 2);
    await Promise.all([
      api.appendRecords(id, [{ 订单号: "A003", 金额: 300 }]),
      api.appendRecords(id, [{ 订单号: "A004", 金额: 400 }]),
    ]);
    assert.equal((await api.listRecords(id)).total, 4);
    const updated = await api.updateRecords(id, [{ rowNumber: 2, values: { 金额: 150 } }]);
    assert.deepEqual(updated.conflicts, []);
    assert.equal((await api.readValues(id, "B2")).values[0][0], "150");
    const before = await api.readCells(id, "B2");
    await api.writeCells(id, [{ address: "B2", raw: 160 }]);
    const conflicted = await api.writeCells(id, [
      { address: "B2", raw: 170, expectedRevision: before.cells[0].revision },
      { address: "C2", raw: "=SUM(B2:B5)" },
    ]);
    assert.equal(conflicted.conflicts.length, 1);
    assert.equal(conflicted.cells.length, 1);
    assert.equal((await api.readValues(id, "C2")).values[0][0], "=SUM(B2:B5)");
    await assert.rejects(
      api.writeValues(id, "A2", [["wrong"]], { expectedWorksheetRevision: 1 }),
      (error) => error instanceof ClientApiError && error.status === 409,
    );
    await assert.rejects(
      api.writeCells(id, [{ address: "ZZ99999", raw: 1 }]),
      (error) => error instanceof ClientApiError && error.status === 400,
    );
    await assert.rejects(
      api.writeValues(id, "A1", [[1, 2], [3]]),
      (error) => error instanceof ClientApiError && error.status === 400,
    );
    await assert.rejects(
      api.appendRecords(id, [{ 不存在: "x" }]),
      (error) => error instanceof ClientApiError && error.status === 400,
    );
    const saved = await api.createVersion("接口快照");
    await api.clearRange(id, "A2:C5");
    assert.equal((await api.listRecords(id)).total, 0);
    await api.restoreVersion(saved.version.id);
    assert.equal((await api.listRecords(id)).total, 4);
    await api.deleteRecords(id, [3]);
    assert.equal((await api.listRecords(id)).total, 3);
    assert.equal(
      (await api.readValues(id, "A3:B3")).values[0].every((value) => value === ""),
      true,
    );
    await api.updateWorksheet(id, { title: "订单归档" });
    assert.equal((await api.getWorksheet(id)).worksheet.title, "订单归档");
    const other = createClient({ baseUrl, room: "other-public-test" });
    assert.equal(
      (await other.getWorkbook()).sheets.some((sheet) => sheet.title === "订单归档"),
      false,
    );
    const beforeReset = await api.getWorksheet(id);
    const otherSheets = (await api.getWorkbook()).sheets.filter((sheet) => sheet.id !== id);
    await assert.rejects(
      api.resetWorksheet(id, { expectedRevision: 0 }),
      (error) => error instanceof ClientApiError && error.status === 409,
    );
    await api.resetWorksheet(id, {
      expectedRevision: beforeReset.worksheet.revision,
      template: "blank",
    });
    const doc = rooms.get("public-test")!.doc;
    const snapshot = doc.getMap<SheetSnapshot>("native").get("snapshot")!;
    const resetSheet = snapshot.sheets.find((sheet) => sheet.id === id)!;
    assert.deepEqual(resetSheet.cells, []);
    assert.equal(resetSheet.charts?.length ?? 0, 0);
    assert.equal(resetSheet.sparklines?.length ?? 0, 0);
    assert.notEqual(resetSheet.rows[0].id, beforeReset.worksheet.rows[0].id);
    assert.notEqual(resetSheet.columns[0].id, beforeReset.worksheet.columns[0].id);
    assert.deepEqual(
      (await api.getWorkbook()).sheets.filter((sheet) => sheet.id !== id),
      otherSheets,
    );

    // Minimal fixture for axis transforms, independent of application examples.
    resetSheet.cells = [
      {
        rowId: resetSheet.rows[4].id,
        columnId: resetSheet.columns[0].id,
        raw: "测试行",
        style: {},
        revision: 1,
      },
      {
        rowId: resetSheet.rows[4].id,
        columnId: resetSheet.columns[5].id,
        raw: "=SUM(B5:E5)",
        style: {},
        revision: 1,
      },
    ];
    resetSheet.charts = [
      {
        id: "test-chart",
        title: "测试图表",
        type: "column",
        top: 4,
        bottom: 4,
        left: 0,
        right: 4,
        headerRow: false,
        x: 0,
        y: 0,
        width: 300,
        height: 200,
        showLegend: false,
      },
    ];
    resetSheet.sparklines = [
      {
        id: "test-spark",
        row: 4,
        col: 13,
        sourceTop: 4,
        sourceBottom: 4,
        sourceLeft: 1,
        sourceRight: 4,
        type: "line",
      },
    ];
    resetSheet.validations = [
      {
        id: "test-validation",
        strict: true,
        top: 4,
        bottom: 4,
        left: 11,
        right: 11,
        type: "list",
        options: ["测试"],
      },
    ];
    doc.getMap<SheetSnapshot>("native").set("snapshot", snapshot);
    const referenceSheet = snapshot.sheets.find((sheet) => sheet.id !== id)!;
    await api.writeCells(referenceSheet.id, [{ address: "C20", raw: "='订单归档'!$B$5" }]);
    doc.getMap("native-names").set("items", [{ name: "测试引用", ref: "'订单归档'!$B$5" }]);
    doc.getMap("native-comments").set("42", {
      id: 42,
      nodeId: snapshot.nodeId,
      worksheetId: id,
      rowId: resetSheet.rows[4].id,
      columnId: resetSheet.columns[1].id,
      authorId: 42,
      authorName: "测试",
      body: "保留评论",
      resolved: false,
      createdAt: "2026-11-28",
      updatedAt: "2026-11-28",
    });
    const inserted = await api.updateAxes(id, {
      op: "insert_row",
      index: 4,
      count: 1,
      expectedRevision: resetSheet.revision,
    });
    assert.equal((await api.readCells(id, "A6")).cells[0].raw, "测试行");
    assert.equal((await api.readCells(referenceSheet.id, "C20")).cells[0].raw, "='订单归档'!$B$6");
    const removed = await api.updateAxes(id, {
      op: "delete_col",
      index: 1,
      count: 1,
      expectedRevision: inserted.worksheet.revision,
    });
    assert.equal((await api.readCells(id, "E6")).cells[0].raw, "=SUM(B6:D6)");
    assert.equal((await api.readCells(referenceSheet.id, "C20")).cells[0].raw, "=#REF!");
    const changed = doc
      .getMap<SheetSnapshot>("native")
      .get("snapshot")!
      .sheets.find((sheet) => sheet.id === id)!;
    assert.equal(changed.charts?.[0].right, 3);
    assert.equal(changed.sparklines?.[0].col, 12);
    assert.equal(changed.validations?.[0].left, 10);
    assert.equal(doc.getMap("native-comments").has("42"), false);
    assert.equal(typeof removed.backupVersionId, "number");
    await api.restoreVersion(removed.backupVersionId!);
    assert.equal((await api.readCells(referenceSheet.id, "C20")).cells[0].raw, "='订单归档'!$B$6");
    assert.equal(doc.getMap("native-comments").has("42"), true);
    const restoredSheet = (await api.getWorksheet(id)).worksheet;
    await api.updateAxes(id, {
      op: "delete_row",
      index: 0,
      count: 1,
      expectedRevision: restoredSheet.revision,
    });
    assert.equal((await api.readCells(referenceSheet.id, "C20")).cells[0].raw, "='订单归档'!$B$5");
    await api.deleteWorksheet(id);
    assert.equal(
      (await api.listWorksheets()).worksheets.some((sheet) => sheet.id === id),
      false,
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const room of rooms.values()) room.doc.destroy();
  }
});
