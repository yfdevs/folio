import { createApp } from "../packages/sdk/src/app";
import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import * as Y from "yjs";
import { createWorkspaceApi } from "../packages/sdk/src/workspace/api";
import type { SheetDataValidation, SheetSnapshot } from "../packages/ui/src/lib/api";
import {
  dropdownColor,
  dropdownValues,
  DROPDOWN_COLORS,
  replaceValidationRange,
} from "../packages/ui/src/pages/sheet/sheet-dropdown-model";
import { evaluateSheetValidation } from "../packages/ui/src/pages/sheet/sheet-rules";

const rule: SheetDataValidation = {
  id: "list",
  top: 0,
  bottom: 9,
  left: 0,
  right: 2,
  type: "list",
  strict: true,
  options: ["进行中", "已完成"],
  multiple: true,
  showColors: true,
  optionColors: { 进行中: "#ffe7b3", 已完成: "#b3e7c4" },
};

test("multi-select validates each value and retains strict-rule precedence", () => {
  assert.equal(evaluateSheetValidation("进行中\n已完成", [rule], 0, 0).valid, true);
  assert.equal(evaluateSheetValidation("进行中\n其他", [rule], 0, 0).valid, false);
  assert.equal(evaluateSheetValidation("", [rule], 0, 0).valid, true);
  assert.equal(
    evaluateSheetValidation("进行中\n已完成", [{ ...rule, multiple: false }], 0, 0).valid,
    false,
  );
  const result = evaluateSheetValidation("其他", [{ ...rule, strict: false }, rule], 0, 0);
  assert.equal(result.strict, true);
  assert.deepEqual(dropdownValues("进行中\n已完成", rule), ["进行中", "已完成"]);
});

test("legacy and saved option colors agree, and disabling colors removes them", () => {
  assert.equal(dropdownColor(rule, "已完成"), "#b3e7c4");
  assert.equal(dropdownColor({ ...rule, optionColors: undefined }, "已完成"), DROPDOWN_COLORS[1]);
  assert.equal(dropdownColor({ ...rule, showColors: false }, "已完成"), undefined);
  assert.equal(
    dropdownColor({ ...rule, optionColors: { 已完成: "url(invalid)" } }, "已完成"),
    DROPDOWN_COLORS[1],
  );
});

test("editing or removing a partial range preserves rules and metadata outside it", () => {
  const target = { top: 3, bottom: 5, left: 1, right: 1 };
  const next = replaceValidationRange([rule], target, { ...rule, ...target, id: "new" });
  assert.equal(next.length, 5);
  for (let row = 0; row < 10; row++)
    for (let col = 0; col < 3; col++) {
      const matches = next.filter(
        (item) => row >= item.top && row <= item.bottom && col >= item.left && col <= item.right,
      );
      assert.equal(matches.length, 1);
      assert.equal(matches[0].id === "new", row >= 3 && row <= 5 && col === 1);
      assert.deepEqual(matches[0].optionColors, rule.optionColors);
    }
  assert.equal(replaceValidationRange([rule], target).length, 4);
});

test("worksheet API persists colors, multi-select settings and selected values", async () => {
  const doc = new Y.Doc();
  const bridge = createWorkspaceApi(() => ({ doc }));
  const server = createServer(createApp({ projectRoot: process.cwd(), workspace: bridge }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const request = async (path: string, method = "GET", body?: unknown) => {
    const init: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Tongge-Room": "dropdown-test",
        "X-Jiange-User-Id": "5",
      },
    };
    if (method !== "GET" && body !== undefined) init.body = JSON.stringify(body);
    const response = await fetch(origin + path, init);
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  };
  try {
    const snapshot: SheetSnapshot = await request("/api/sheets/9");
    const sheet = snapshot.sheets[0];
    await request(`/api/sheets/9/worksheets/${sheet.id}`, "PATCH", { validations: [rule] });
    const cell = sheet.cells.find(
      (item) => item.rowId === sheet.rows[0].id && item.columnId === sheet.columns[0].id,
    );
    await request("/api/sheets/9/cells", "POST", {
      worksheetId: sheet.id,
      mutationId: "dropdown-value",
      cells: [
        {
          rowId: sheet.rows[0].id,
          columnId: sheet.columns[0].id,
          expectedRevision: cell?.revision ?? 0,
          raw: "进行中\n已完成",
        },
      ],
    });
    const saved: SheetSnapshot = await request("/api/sheets/9");
    assert.deepEqual(saved.sheets[0].validations, [rule]);
    assert.equal(
      saved.sheets[0].cells.find(
        (item) => item.rowId === sheet.rows[0].id && item.columnId === sheet.columns[0].id,
      )?.raw,
      "进行中\n已完成",
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    doc.destroy();
  }
});
