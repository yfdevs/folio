import { createApp } from "../packages/sdk/src/app";
import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import * as Y from "yjs";
import { seed } from "@folio/core/sheet";
import { WebSocket } from "ws";
import { createWorkspaceApi } from "../packages/sdk/src/workspace/api";
import type { SheetSnapshot, SheetBatchResult } from "@folio/ui/types";

test("original UI API: concurrent saves, conflict receipt, websocket revision, structural changes and version restore", async () => {
  const docs = new Map<string, Y.Doc>();
  const bridge = createWorkspaceApi((id) => {
    if (!docs.has(id)) {
      const legacy = new Y.Doc();
      seed(legacy);
      legacy.getMap("meta").set("chart:main", "true");
      legacy.getMap("meta").set("revenue:main", "true");
      legacy.getMap("cells").set("main:B2", { raw: "100" });
      legacy.getMap("cells").set("main:C2", { raw: "200" });
      docs.set(id, legacy);
    }
    return { doc: docs.get(id)! };
  });
  const server = createServer(createApp({ projectRoot: process.cwd(), workspace: bridge }));
  bridge.install(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const init: RequestInit = {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Tongge-Room": "test",
        "X-Jiange-User-Id": "5",
      },
    };
    if (method !== "GET" && body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(origin + path, init);
    assert.equal(res.status, 200, await res.clone().text());
    return res.json();
  }
  const socket = new WebSocket(
    origin.replace("http", "ws") + "/api/sheets/9/ws?room=test&userId=7&name=Bob",
  );
  try {
    await once(socket, "open");
    const initial = await request<SheetSnapshot>("/api/sheets/9"),
      ws = initial.sheets[0];
    assert.equal(ws.charts?.length, 1);
    assert.equal(ws.sparklines?.length, 5);
    const rowId = ws.rows[1].id,
      col1 = ws.columns[1].id,
      col2 = ws.columns[2].id;
    const revision = new Promise<Record<string, unknown>>((resolve) =>
      socket.on("message", (data) => {
        const bytes = Buffer.isBuffer(data)
          ? data
          : Array.isArray(data)
            ? Buffer.concat(data)
            : Buffer.from(data);
        const m = JSON.parse(bytes.toString("utf8"));
        if (m.type === "revision") resolve(m);
      }),
    );
    const batch = {
      mutationId: "first",
      worksheetId: ws.id,
      cells: [{ rowId, columnId: col1, expectedRevision: 1, raw: "300" }],
    };
    const first = await request<SheetBatchResult>("/api/sheets/9/cells", "POST", batch);
    assert.equal(first.cells[0].raw, "300");
    assert.equal((await revision).workbookRevision, first.workbookRevision);
    const replay = await request<SheetBatchResult>("/api/sheets/9/cells", "POST", batch);
    assert.equal(replay.replayed, true);
    const sameValue = await request<SheetBatchResult>("/api/sheets/9/cells", "POST", {
      ...batch,
      mutationId: "same-value-stale-revision",
    });
    assert.equal(sameValue.conflicts?.length, 0);
    assert.equal(sameValue.cells[0].revision, first.cells[0].revision);
    const sameStyle = await request<SheetBatchResult>("/api/sheets/9/cells", "POST", {
      ...batch,
      mutationId: "same-style-stale-revision",
      cells: [{ rowId, columnId: col1, expectedRevision: 1, style: first.cells[0].style }],
    });
    assert.equal(sameStyle.conflicts?.length, 0);
    assert.equal(sameStyle.cells[0].revision, first.cells[0].revision);
    const conflict = await request<SheetBatchResult>("/api/sheets/9/cells", "POST", {
      ...batch,
      mutationId: "stale",
      cells: [{ rowId, columnId: col1, expectedRevision: 1, raw: "wrong" }],
    });
    assert.equal(conflict.conflicts?.length, 1);
    assert.equal(conflict.conflicts?.[0].currentRaw, "300");
    await Promise.all([
      request("/api/sheets/9/cells", "POST", {
        mutationId: "parallel-a",
        worksheetId: ws.id,
        cells: [{ rowId, columnId: col1, expectedRevision: 2, raw: "310" }],
      }),
      request("/api/sheets/9/cells", "POST", {
        mutationId: "parallel-b",
        worksheetId: ws.id,
        cells: [{ rowId, columnId: col2, expectedRevision: 1, raw: "320" }],
      }),
    ]);
    const updated = await request<SheetSnapshot>("/api/sheets/9");
    assert.equal(
      updated.sheets[0].cells.find((c) => c.rowId === rowId && c.columnId === col1)?.raw,
      "310",
    );
    assert.equal(
      updated.sheets[0].cells.find((c) => c.rowId === rowId && c.columnId === col2)?.raw,
      "320",
    );
    const version = await request<{ version: { id: number } }>("/api/sheets/9/versions", "POST", {
      label: "saved",
    });
    await request(`/api/sheets/9/worksheets/${ws.id}`, "PATCH", { frozenRows: 1 });
    const restored = await request<SheetSnapshot>(
      `/api/sheets/9/versions/${version.version.id}/restore`,
      "POST",
      {},
    );
    assert.equal(restored.sheets[0].frozenRows, 0);
    assert.ok(restored.workbookRevision > updated.workbookRevision);
    const created = await request<{ worksheet: { id: number } }>(
      "/api/sheets/9/worksheets",
      "POST",
      { title: "New" },
    );
    await request(`/api/sheets/9/worksheets/${created.worksheet.id}/axes`, "POST", {
      op: "insert_row",
      index: 2,
      count: 2,
    });
    const final = await request<SheetSnapshot>("/api/sheets/9");
    assert.equal(final.sheets[1].rows.length, 102);
  } finally {
    socket.terminate();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const doc of docs.values()) doc.destroy();
  }
});
