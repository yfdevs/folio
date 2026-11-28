import { expect, test, vi } from "vite-plus/test";
import { createWorkspaceSession } from "../apps/web/src/workspace-session";
import { installWorkspaceTransport } from "../apps/web/src/workspace-transport";
import { workspaceNodeId } from "@folio/core";

function browserAt(url: string) {
  const location = new URL(url);
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  class Socket {
    constructor(
      public url: URL,
      public protocols?: string | string[],
    ) {}
  }
  const replaceState = vi.fn();
  const browser = {
    location,
    history: { replaceState },
    sessionStorage: storage,
    localStorage: storage,
    crypto: {
      randomUUID: () => "generated-room",
      getRandomValues: (array: Uint32Array) => {
        array[0] = 123;
        return array;
      },
    },
    fetch: vi.fn(async () => new Response("{}")),
    WebSocket: Socket,
  };
  return { browser: browser as unknown as Window & typeof globalThis, values, replaceState };
}

test.each([
  ["https://folio.test/?room=query#/s/shared", "query"],
  ["https://folio.test/#/s/shared", "shared"],
  ["https://folio.test/#/p/previous", "previous"],
  ["https://folio.test/?room=invalid!#/s/shared", "generated-room"],
  ["https://folio.test/", "generated-room"],
])("room resolution preserves link precedence: %s", (url, room) => {
  const { browser, replaceState } = browserAt(url);
  const session = createWorkspaceSession(browser);
  expect(session.room).toBe(room);
  expect(session.nodeId).toBe(workspaceNodeId(room));
  expect(replaceState).toHaveBeenCalledWith(null, "", `?room=${room}${browser.location.hash}`);
});

test("existing visitor identity and unrelated query parameters survive startup", () => {
  const { browser, values, replaceState } = browserAt(
    "https://folio.test/?room=existing&tab=notes",
  );
  values.set("tongge-native-user", "42");
  values.set("tongge-name", " 林晓 ");
  const session = createWorkspaceSession(browser);
  expect(session.userId).toBe(42);
  expect(session.name).toBe("林晓");
  expect(session.me.user.name).toBe("林晓");
  expect(replaceState).toHaveBeenCalledWith(null, "", "?room=existing&tab=notes");
});

test("new visitors retain their session identity across reloads", () => {
  const { browser } = browserAt("https://folio.test/?room=existing");
  const first = createWorkspaceSession(browser);
  expect(first.userId).toBe(124);
  expect(first.name).toBe("访客124");
  expect(createWorkspaceSession(browser).userId).toBe(first.userId);
});

test("room transport preserves request headers and reads updated display names", async () => {
  const { browser } = browserAt("https://folio.test/?room=existing");
  const transport = vi.mocked(browser.fetch);
  const session = createWorkspaceSession(browser);
  installWorkspaceTransport(browser, session);
  const request = new Request("https://folio.test/api/sheets/1", {
    headers: { Authorization: "example" },
  });
  await browser.fetch(request);
  const headers = transport.mock.calls[0][1]?.headers as Headers;
  expect(headers.get("Authorization")).toBe("example");
  expect(headers.get("X-Tongge-Room")).toBe("existing");
  session.name = "新名字";
  await browser.fetch("/api/sheets/1", {
    method: "PATCH",
    body: "{}",
    headers: { "X-Custom": "kept" },
  });
  const init = transport.mock.calls[1][1]!;
  expect((init.headers as Headers).get("X-Tongge-Name")).toBe(encodeURIComponent("新名字"));
  expect((init.headers as Headers).get("X-Custom")).toBe("kept");
  expect(init.method).toBe("PATCH");
  expect(init.body).toBe("{}");
});

test("non API and external fetches are passed through unchanged", async () => {
  const { browser } = browserAt("https://folio.test/?room=existing");
  const transport = vi.mocked(browser.fetch);
  installWorkspaceTransport(browser, createWorkspaceSession(browser));
  const init = { headers: { "X-Custom": "kept" } };
  for (const url of ["/assets/app.js", "https://external.test/api/items"]) {
    await browser.fetch(url, init);
    expect(transport).toHaveBeenLastCalledWith(url, init);
  }
});

test("WebSocket room identity, existing query and protocols are preserved", () => {
  const { browser } = browserAt("https://folio.test/?room=existing");
  const session = createWorkspaceSession(browser);
  installWorkspaceTransport(browser, session);
  session.name = "协作者";
  const socket = new browser.WebSocket("wss://folio.test/api/sheets/1/ws?token=kept", ["protocol"]);
  const url = new URL(String(socket.url));
  expect(url.searchParams.get("room")).toBe("existing");
  expect(url.searchParams.get("name")).toBe("协作者");
  expect(url.searchParams.get("userId")).toBe(String(session.userId));
  expect(url.searchParams.get("token")).toBe("kept");
  expect((socket as unknown as { protocols: string[] }).protocols).toEqual(["protocol"]);
  const other = new browser.WebSocket("wss://folio.test/sync?room=legacy");
  expect(new URL(String(other.url)).searchParams.get("room")).toBe("legacy");
});
