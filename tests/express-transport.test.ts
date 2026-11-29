import { expect, test } from "vite-plus/test";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Y from "yjs";
import { createApp } from "../packages/sdk/src/app";
import { createWorkspaceApi } from "../packages/sdk/src/workspace/api";

test("Express preserves mounted API paths, legacy bodies and JSON errors without consuming streams twice", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "workspace-http-"));
  const doc = new Y.Doc();
  const workspace = createWorkspaceApi(() => ({ doc }));
  const server = createServer(createApp({ projectRoot, workspace }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const headers = { "X-Tongge-Room": "transport" };
  try {
    const health = await fetch(origin + "/health");
    expect(health.status).toBe(200);
    expect(health.headers.get("x-powered-by")).toBeNull();
    expect(await health.text()).toBe("ok");
    const initial = await fetch(origin + "/api/sheets/9", { headers });
    const snapshot = await initial.json();
    expect(initial.headers.get("cache-control")).toBe("no-store");
    expect(snapshot.sheets).toHaveLength(1);
    // Previous clients can send JSON without application/json; the adapter owns parsing.
    const update = await fetch(origin + "/api/sheets/9/account-title", {
      method: "POST",
      headers,
      body: JSON.stringify({ title: "新标题" }),
    });
    expect(update.status).toBe(200);
    expect((await update.json()).title).toBe("新标题");
    const publicResponse = await fetch(origin + "/api/v1/rooms/transport/workbook");
    expect((await publicResponse.json()).title).toBe("新标题");
    const malformed = await fetch(origin + "/api/sheets/9/account-title", {
      method: "POST",
      headers,
      body: '{"title":',
    });
    expect(malformed.status).toBe(400);
    expect((await malformed.json()).error).toBe("invalid_request");
    const unknown = await fetch(origin + "/api/unsupported", { headers });
    expect(unknown.status).toBe(501);
    expect((await unknown.json()).error).toBe("not_integrated");
    const missingRoom = await fetch(origin + "/api/sheets/9");
    expect(missingRoom.status).toBe(400);
    expect((await missingRoom.json()).error).toBe("invalid_room");
    const invalidUrl = await fetch(origin + "/%E0%A4%A");
    expect(invalidUrl.status).toBe(400);
    expect((await invalidUrl.json()).error).toBe("invalid_request");
    expect(await (await fetch(origin + "/health")).text()).toBe("ok");
  } finally {
    workspace.close();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    doc.destroy();
    await rm(projectRoot, { recursive: true, force: true });
  }
});
