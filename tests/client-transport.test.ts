import { test, vi } from "vite-plus/test";
import assert from "node:assert/strict";
import { createClient, ApiError } from "../packages/client/src/index";
import type { ClientOptions } from "../packages/client/src/index";

test("HTTP clients can generate mutation IDs without randomUUID", async () => {
  const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  vi.stubGlobal("crypto", { getRandomValues });
  const ids: string[] = [];
  try {
    const client = createClient({
      baseUrl: "http://192.168.1.10:3001",
      room: "lan-room",
      fetch: async (_url, init) => {
        const body = init?.body;
        assert.ok(typeof body === "string");
        ids.push(JSON.parse(body).mutationId);
        return Response.json({ cells: [], conflicts: [] });
      },
    });
    await client.writeValues(1, "A1", [["first"]]);
    await client.writeValues(1, "A1", [["second"]]);
    expectId(ids[0]);
    expectId(ids[1]);
    assert.notEqual(ids[0], ids[1]);
  } finally {
    vi.unstubAllGlobals();
  }
});

function expectId(id: string) {
  assert.match(id, /^[a-f0-9]{32}$/);
}

test("client sends methods, JSON bodies, encoded paths and identity headers through injected fetch", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const options: ClientOptions = {
    baseUrl: "https://service.example/",
    room: "room_1-test",
    userId: 0,
    name: "张 三",
    fetch: async (url, init) => {
      calls.push({
        url: typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
        init: init!,
      });
      return Response.json({ title: "returned" });
    },
  };
  const client = createClient(options);
  assert.deepEqual(await client.renameWorkbook("新标题", "旧标题"), { title: "returned" });
  await client.readValues(7, "A1:B2");
  await client.createWorksheet("订单");
  await client.writeValues(7, "A1", [[0, false, null]], { mutationId: "write-1" });
  await client.deleteWorksheet(7);
  await client.clearValues(7, "A1:B2", { mutationId: "clear-1" });
  assert.deepEqual(
    calls.map(({ url, init }) => [url, init.method, init.body]),
    [
      [
        "https://service.example/api/v1/rooms/room_1-test/workbook",
        "PATCH",
        '{"title":"新标题","expectedTitle":"旧标题"}',
      ],
      [
        "https://service.example/api/v1/rooms/room_1-test/worksheets/7/values?range=A1%3AB2",
        "GET",
        undefined,
      ],
      ["https://service.example/api/v1/rooms/room_1-test/worksheets", "POST", '{"title":"订单"}'],
      [
        "https://service.example/api/v1/rooms/room_1-test/worksheets/7/values",
        "PUT",
        '{"start":"A1","values":[[0,false,null]],"mutationId":"write-1"}',
      ],
      ["https://service.example/api/v1/rooms/room_1-test/worksheets/7", "DELETE", undefined],
      [
        "https://service.example/api/v1/rooms/room_1-test/worksheets/7/cells",
        "DELETE",
        '{"range":"A1:B2","mutationId":"clear-1"}',
      ],
    ],
  );
  for (const { init } of calls) {
    assert.deepEqual(init.headers, {
      "Content-Type": "application/json",
      "X-User-Id": "0",
      "X-User-Name": "%E5%BC%A0%20%E4%B8%89",
    });
    assert.ok(init.signal instanceof AbortSignal);
  }
});

test("client uses global fetch and default headers, with a fresh timeout signal for each request", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  const signals: (AbortSignal | null | undefined)[] = [];
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    signals.push(init?.signal);
    assert.deepEqual(init?.headers, {
      "Content-Type": "application/json",
      "X-User-Id": "1",
      "X-User-Name": "%E7%A8%8B%E5%BA%8F%E8%B0%83%E7%94%A8",
    });
    assert.equal(Object.hasOwn(init!, "body"), false);
    return Response.json({});
  });
  try {
    const client = createClient({ baseUrl: "https://service.example", room: "a" });
    await client.getWorkbook();
    await client.getWorkbook();
    await createClient({
      baseUrl: "https://service.example",
      room: "a",
      timeoutMs: 0,
    }).getWorkbook();
    assert.deepEqual(timeout.mock.calls, [[30000], [30000], [0]]);
    assert.ok(signals[0] instanceof AbortSignal);
    assert.notEqual(signals[0], signals[1]);
  } finally {
    fetch.mockRestore();
    timeout.mockRestore();
  }
});

test("client propagates an injected fetch timeout rejection unchanged", async () => {
  const client = createClient({
    baseUrl: "https://service.example",
    room: "a",
    timeoutMs: 5,
    fetch: async (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init!.signal!;
        const timer = setTimeout(() => reject(new Error("request did not abort")), 1000);
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            reject(signal.reason);
          },
          { once: true },
        );
      }),
  });
  await assert.rejects(
    client.getWorkbook(),
    (error) => error instanceof DOMException && error.name === "TimeoutError",
  );
});

test("client preserves HTTP error payloads and message fallback", async () => {
  for (const payload of [
    { error: "conflict", message: "版本冲突", revision: 9 },
    { error: "unavailable" },
    { message: "" },
  ]) {
    const client = createClient({
      baseUrl: "https://service.example",
      room: "a",
      fetch: async () => Response.json(payload, { status: 409 }),
    });
    await assert.rejects(client.getWorkbook(), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.deepEqual(error.payload, payload);
      assert.equal(error.message, payload.message ?? "接口请求失败 (409)");
      return true;
    });
  }
});

test("client preserves network and JSON parsing errors, including on HTTP failures", async () => {
  const failure = new TypeError("network unavailable");
  const client = createClient({
    baseUrl: "https://service.example",
    room: "a",
    fetch: async () => {
      throw failure;
    },
  });
  await assert.rejects(client.getWorkbook(), (error) => error === failure);
  for (const status of [200, 503]) {
    const malformed = createClient({
      baseUrl: "https://service.example",
      room: "a",
      fetch: async () => new Response("not JSON", { status }),
    });
    await assert.rejects(malformed.getWorkbook(), SyntaxError);
  }
});

test("client validates room synchronously before making requests", async () => {
  let calls = 0;
  const fetch: typeof globalThis.fetch = async () => {
    calls++;
    return Response.json({});
  };
  for (const room of ["", "a".repeat(65), "../room", "a/b", "a b", "房间", "a\n"]) {
    assert.throws(() => createClient({ baseUrl: "https://service.example", room, fetch }), {
      message: "无效的 room",
    });
  }
  assert.equal(calls, 0);
  for (const room of ["a", "a".repeat(64), "AZ_09-z"]) {
    await createClient({ baseUrl: "https://service.example", room, fetch }).getWorkbook();
  }
  assert.equal(calls, 3);
});
