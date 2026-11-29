import { createApp } from "../packages/sdk/src/app";
import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import * as Y from "yjs";
import { createClient, ApiError } from "../packages/client/src/index";
import * as clientExports from "../packages/client/src/index";
import { createWorkspaceApi } from "../packages/sdk/src/workspace/api";

test("client sends neutral identity headers and exposes its named API error", async () => {
  let received: Headers | undefined;
  let fail = false;
  const api = createClient({
    baseUrl: "http://localhost",
    room: "identity-test",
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
  assert.equal(received?.get("X-User-Id"), "42");
  assert.equal(decodeURIComponent(received!.get("X-User-Name")!), "协作用户");
  fail = true;
  await assert.rejects(
    api.getWorkbook(),
    (error) => error instanceof ApiError && error.status === 400,
  );
});

test("neutral headers and previous clients preserve the identity recorded by the server", async () => {
  const doc = new Y.Doc();
  const bridge = createWorkspaceApi(() => ({ doc }));
  const server = createServer(createApp({ projectRoot: process.cwd(), workspace: bridge }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for (const [idHeader, nameHeader, uid] of [
      ["X-User-Id", "X-User-Name", 42],
      ["X-Misu-User-Id", "X-Misu-Name", 43],
      ["X-Jiange-User-Id", "X-Tongge-Name", 44],
    ] as const) {
      const response = await fetch(origin + "/api/v1/rooms/collab-branding/versions", {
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

test("client exposes only neutral public method and error names", () => {
  assert.deepEqual(Object.keys(clientExports).sort(), [
    "ApiError",
    "createClient",
    "createDriveClient",
  ]);
});
