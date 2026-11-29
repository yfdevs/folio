import { expect, test } from "vite-plus/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { createWorkspaceServer } from "../apps/server/src/server";

test("only the owner capability can trash or restore, all read/write and sync paths respect deletion after restart", async () => {
  const directory = await mkdtemp(join(tmpdir(), "folio-resource-owner-"));
  let app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: directory });
  let origin = "";
  const sockets: WebSocket[] = [];
  const start = async () => {
    app.server.listen(0, "127.0.0.1");
    await once(app.server, "listening");
    origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  };
  const post = (path: string, payload: unknown, ownerKey?: string) =>
    fetch(origin + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Folio-User-Id": "7",
        ...(ownerKey ? { "X-Folio-Owner-Key": ownerKey } : {}),
      },
      body: JSON.stringify(payload),
    });
  const connect = (path: string) => {
    const ws = new WebSocket(origin.replace("http", "ws") + path);
    sockets.push(ws);
    return ws;
  };
  await start();
  try {
    const created = await post("/api/resources", { kind: "sheet", room: "owned-sheet", userId: 7 });
    expect(created.status).toBe(201);
    const { ownerKey } = await created.json();
    expect(ownerKey).toHaveLength(43);
    const sheet = await fetch(origin + "/api/sheets/1", {
      headers: { "X-Tongge-Room": "owned-sheet" },
    });
    expect(sheet.status).toBe(200);
    const ws = connect("/api/sheets/1/ws?room=owned-sheet&userId=8");
    await once(ws, "open");
    const raw = connect("/sync?room=owned-sheet");
    await once(raw, "open");
    expect((await post("/api/resources/sheet/owned-sheet/trash", {})).status).toBe(403);
    expect((await post("/api/resources/sheet/owned-sheet/trash", {}, "forged-key")).status).toBe(
      403,
    );
    const closed = once(ws, "close"),
      rawClosed = once(raw, "close");
    expect((await post("/api/resources/sheet/owned-sheet/trash", {}, ownerKey)).status).toBe(200);
    expect((await closed)[0]).toBe(4004);
    expect((await rawClosed)[0]).toBe(4004);
    expect(
      (await fetch(origin + "/api/sheets/1", { headers: { "X-Tongge-Room": "owned-sheet" } }))
        .status,
    ).toBe(410);
    expect((await fetch(origin + "/api/v1/rooms/owned-sheet/workbook")).status).toBe(410);
    expect(
      (
        await fetch(origin + "/api/sheets/1/cells", {
          method: "POST",
          headers: { "X-Tongge-Room": "owned-sheet", "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
    ).toBe(410);
    const reconnect = connect("/api/sheets/1/ws?room=owned-sheet");
    expect((await once(reconnect, "close"))[0]).toBe(4004);
    const bypass = connect("/sync?room=owned-sheet");
    expect((await once(bypass, "close"))[0]).toBe(4004);
    const strangerStatus = await (
      await post("/api/resources/status", { resources: [{ kind: "sheet", room: "owned-sheet" }] })
    ).json();
    expect(strangerStatus.resources[0].canManage).toBe(false);
    expect(JSON.stringify(strangerStatus)).not.toContain(ownerKey);
    await app.close();
    app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: directory });
    await start();
    expect(
      (await fetch(origin + "/api/sheets/1", { headers: { "X-Tongge-Room": "owned-sheet" } }))
        .status,
    ).toBe(410);
    expect((await post("/api/resources/sheet/owned-sheet/restore", {}, ownerKey)).status).toBe(200);
    expect(
      (await fetch(origin + "/api/sheets/1", { headers: { "X-Tongge-Room": "owned-sheet" } }))
        .status,
    ).toBe(200);
    // Opening an old unowned resource must never let an arbitrary visitor claim it.
    await fetch(origin + "/api/sheets/2", { headers: { "X-Tongge-Room": "legacy-sheet" } });
    expect(
      (await post("/api/resources", { kind: "sheet", room: "legacy-sheet", userId: 7 })).status,
    ).toBe(409);
  } finally {
    for (const ws of sockets) ws.terminate();
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("document deletion disconnects current clients, rejects new clients and keeps content for owner recovery", async () => {
  const directory = await mkdtemp(join(tmpdir(), "folio-doc-owner-"));
  const app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: directory });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  const post = (path: string, payload: unknown, ownerKey?: string) =>
    fetch(origin + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(ownerKey ? { "X-Folio-Owner-Key": ownerKey } : {}),
      },
      body: JSON.stringify(payload),
    });
  let ws: WebSocket | undefined, retry: WebSocket | undefined;
  try {
    const { ownerKey } = await (
      await post("/api/resources", { kind: "doc", room: "owned-doc", userId: 8 })
    ).json();
    expect((await fetch(origin + "/api/documents/owned-doc")).status).toBe(200);
    ws = new WebSocket(origin.replace("http", "ws") + "/api/documents/owned-doc/ws");
    await once(ws, "open");
    const closed = once(ws, "close");
    expect((await post("/api/resources/doc/owned-doc/trash", {}, ownerKey)).status).toBe(200);
    expect((await closed)[0]).toBe(4004);
    expect((await fetch(origin + "/api/documents/owned-doc")).status).toBe(410);
    expect((await post("/api/documents/owned-doc/versions", { name: "bypass" })).status).toBe(410);
    retry = new WebSocket(origin.replace("http", "ws") + "/api/documents/owned-doc/ws");
    expect((await once(retry, "close"))[0]).toBe(4004);
    expect((await post("/api/resources/doc/owned-doc/restore", {}, ownerKey)).status).toBe(200);
    expect((await fetch(origin + "/api/documents/owned-doc")).status).toBe(200);
  } finally {
    ws?.terminate();
    retry?.terminate();
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
