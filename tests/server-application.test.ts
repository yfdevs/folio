import { expect, test } from "vite-plus/test";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { createWorkspaceServer } from "../packages/sdk/src/server";
import type { SheetChart, SheetSnapshot } from "@folio/core/sheet";

test("composed server serves health, persists chart positions and rejects stale chart patches", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-application-"));
  const app = createWorkspaceServer({ projectRoot: root, dataDir: join(root, "data") });
  const sockets: WebSocket[] = [];
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const headers = { "X-Tongge-Room": "chart-room", "Content-Type": "application/json" };
  try {
    expect(await (await fetch(origin + "/health")).text()).toBe("ok");
    const initial: SheetSnapshot = await (
      await fetch(origin + "/api/sheets/9", { headers })
    ).json();
    const sheet = initial.sheets[0];
    const chart: SheetChart = {
      id: "chart",
      type: "column",
      title: "测试图表",
      top: 0,
      left: 0,
      bottom: 2,
      right: 1,
      headerRow: true,
      x: 30,
      y: 80,
      width: 500,
      height: 300,
      showLegend: true,
      showValues: false,
    };
    const socket = new WebSocket(
      origin.replace("http", "ws") + "/api/sheets/9/ws?room=chart-room&userId=1",
    );
    sockets.push(socket);
    await once(socket, "open");
    async function patch(charts: SheetChart[], expectedRevision: number) {
      return fetch(`${origin}/api/sheets/9/worksheets/${sheet.id}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ charts, expectedRevision }),
      });
    }
    const first = await patch([chart], sheet.revision);
    expect(first.status).toBe(200);
    const created = await first.json();
    const moved = { ...chart, x: 240, y: 180, width: 620, height: 340 };
    const revision = once(socket, "message");
    const response = await patch([moved], created.worksheet.revision);
    expect(response.status).toBe(200);
    const saved = await response.json();
    expect(saved.worksheet.charts).toEqual([moved]);
    expect(saved.worksheet.revision).toBe(created.worksheet.revision + 1);
    const [message] = await revision;
    expect(JSON.parse((message as Buffer).toString("utf8")).type).toBe("revision");
    const stale = await patch([chart], created.worksheet.revision);
    expect(stale.status).toBe(409);
    expect((await stale.json()).error).toBe("worksheet_conflict");
    const reloaded: SheetSnapshot = await (
      await fetch(origin + "/api/sheets/9", { headers })
    ).json();
    expect(reloaded.sheets[0].charts).toEqual([moved]);
    expect(reloaded.workbookRevision).toBe(saved.workbookRevision);
  } finally {
    for (const socket of sockets) socket.terminate();
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("application close releases both WebSocket protocols and room state and is repeatable", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-shutdown-"));
  const app = createWorkspaceServer({ projectRoot: root, dataDir: join(root, "data") });
  const sockets: WebSocket[] = [];
  try {
    app.server.listen(0, "127.0.0.1");
    await once(app.server, "listening");
    const origin = `ws://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    for (const path of ["/sync?room=lifecycle", "/api/sheets/9/ws?room=lifecycle&userId=1"]) {
      const socket = new WebSocket(origin + path);
      sockets.push(socket);
      await once(socket, "open");
    }
    expect(app.roomStore.rooms.size).toBe(1);
    const closed = sockets.map((socket) => once(socket, "close"));
    const first = app.close();
    expect(app.close()).toBe(first);
    await first;
    await Promise.all(closed);
    expect(app.server.listening).toBe(false);
    expect(app.roomStore.rooms.size).toBe(0);
    await app.close();
  } finally {
    for (const socket of sockets) socket.terminate();
    await app.close();
    await rm(root, { recursive: true, force: true });
  }
});
