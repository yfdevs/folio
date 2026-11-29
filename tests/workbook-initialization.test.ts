import { createApp } from "../packages/sdk/src/app";
import { expect, test } from "vite-plus/test";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRoomStore } from "../packages/sdk/src/collaboration/rooms";
import { createWorkspaceApi } from "../packages/sdk/src/workspace/api";
import { createClient } from "../packages/client/src/index";
import type { SheetSnapshot } from "@folio/core/sheet";

test("new rooms are blank, saved workbooks survive restart, and rooms stay independent", async () => {
  const directory = await mkdtemp(join(tmpdir(), "collab-initialization-"));
  async function open() {
    const store = createRoomStore(directory);
    const api = createWorkspaceApi(store.getRoom);
    const server = createServer(createApp({ projectRoot: process.cwd(), workspace: api }));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return {
      store,
      client: (room: string) => createClient({ baseUrl, room }),
      snapshot: async (room: string): Promise<SheetSnapshot> => {
        const response = await fetch(`${baseUrl}/api/sheets/9`, {
          headers: { "X-Tongge-Room": room },
        });
        expect(response.status).toBe(200);
        return response.json();
      },
      close: async () => {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        for (const room of store.rooms.values()) room.doc.destroy();
      },
    };
  }
  let service: Awaited<ReturnType<typeof open>> | undefined;
  try {
    service = await open();
    const initial = await service.snapshot("saved");
    expect(initial.title).toBe("未命名表格");
    expect(initial.sheets).toHaveLength(1);
    const sheet = initial.sheets[0];
    expect(sheet.title).toBe("工作表1");
    expect(sheet.rows).toHaveLength(100);
    expect(sheet.columns).toHaveLength(26);
    expect(sheet.cells).toEqual([]);
    expect(sheet.charts).toEqual([]);
    expect(sheet.sparklines).toEqual([]);
    await service
      .client("saved")
      .writeCells(sheet.id, [{ address: "A1", raw: "持久化内容", stylePatch: { bold: true } }]);
    await service.client("saved").renameWorkbook("我的工作簿");
    const saved = await service.snapshot("saved");
    await service.close();
    service = undefined;
    service = await open();
    expect(await service.snapshot("saved")).toEqual(saved);
    const fresh = await service.snapshot("fresh");
    expect(fresh.title).toBe("未命名表格");
    expect(fresh.sheets[0].cells).toEqual([]);
    expect(fresh.sheets[0].charts).toEqual([]);
    expect(await service.snapshot("saved")).toEqual(saved);
  } finally {
    await service?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
