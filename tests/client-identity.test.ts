import { createApp } from "../apps/server/src/app";
import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import * as Y from "yjs";
import {
  createClient,
  ClientApiError,
  createFolioClient,
  FolioApiError,
} from "../packages/client/src/index";
import { createWorkspaceApi } from "../apps/server/src/workspace/api";

test("Folio client sends branded headers and exposes its named API error", async () => {
  let received: Headers | undefined;
  let fail = false;
  const api = createClient({
    baseUrl: "http://localhost",
    room: "folio",
    userId: 42,
    name: "协作用户",
    fetch: async (_url, init) => {
      received = new Headers(init?.headers);
      return new Response(JSON.stringify(fail ? { message: "无效请求" } : { sheets: [] }), {
        status: fail ? 400 : 200,
      });
    },
  });
  await api.getWorkbook();
  assert.equal(received?.get("X-Folio-User-Id"), "42");
  assert.equal(decodeURIComponent(received!.get("X-Folio-Name")!), "协作用户");
  fail = true;
  await assert.rejects(
    api.getWorkbook(),
    (error) => error instanceof ClientApiError && error.status === 400,
  );
});

test("Folio headers and previous clients preserve the identity recorded by the server", async () => {
  const doc = new Y.Doc();
  const bridge = createWorkspaceApi(() => ({ doc }));
  const server = createServer(createApp({ projectRoot: process.cwd(), workspace: bridge }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for (const [idHeader, nameHeader, uid] of [
      ["X-Folio-User-Id", "X-Folio-Name", 42],
      ["X-Misu-User-Id", "X-Misu-Name", 43],
      ["X-Jiange-User-Id", "X-Tongge-Name", 44],
    ] as const) {
      const response = await fetch(origin + "/api/v1/rooms/folio-branding/versions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [idHeader]: String(uid),
          [nameHeader]: encodeURIComponent("协作用户"),
        },
        body: JSON.stringify({ label: `品牌兼容测试-${uid}` }),
      });
      assert.equal(response.status, 200, await response.clone().text());
      const result = await response.json();
      assert.equal(result.version.createdBy, uid);
      assert.equal(result.version.actorName, "协作用户");
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    doc.destroy();
  }
});

test("previous public client names remain aliases of the neutral API", () => {
  assert.equal(createFolioClient, createClient);
  assert.equal(FolioApiError, ClientApiError);
});
