import { expect, test, vi } from "vite-plus/test";
import { createWorkspaceSession } from "../apps/web/src/workspace-session";
import { installWorkspaceTransport } from "../apps/web/src/workspace-transport";
import { workspaceNodeId } from "@folio/core";
import { colorFor } from "../packages/ui/src/lib/presence";

function browserAt(url: string, values = new Map<string, string>(), entropy = 123) {
  const location = new URL(url);
  const sessionValues = new Map<string, string>();
  const storage = (entries: Map<string, string>) => ({
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  });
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
    sessionStorage: storage(sessionValues),
    localStorage: storage(values),
    crypto: {
      randomUUID: () => "generated-room",
      getRandomValues: (array: Uint32Array) => {
        array[0] = entropy;
        return array;
      },
    },
    fetch: vi.fn(async () => new Response("{}")),
    WebSocket: Socket,
  };
  return {
    browser: browser as unknown as Window & typeof globalThis,
    values,
    sessionValues,
    replaceState,
  };
}

test("LAN HTTP startup works when the browser does not expose randomUUID", async () => {
  const { browser } = browserAt("http://192.168.1.10:3001/");
  Object.defineProperty(browser.crypto, "randomUUID", { value: undefined });
  const session = await createWorkspaceSession(browser);
  expect(session.room).toBe("");
  expect(session.userId).toBeGreaterThan(0);
  expect(session.nodeId).toBe(0);
  expect(session.home).toBe(true);
});

test.each([
  ["https://service.test/?room=query#/s/shared", "query", "/sheets/query"],
  ["https://service.test/#/s/shared", "shared", "/sheets/shared"],
  ["https://service.test/#/p/previous", "previous", "/sheets/previous"],
  ["https://service.test/#/d/notes", "notes", "/docs/notes"],
  ["https://service.test/?room=invalid!#/s/shared", "", "/"],
  ["https://service.test/", "", "/"],
  ["https://service.test/docs/abc", "abc", "/docs/abc"],
  ["https://service.test/docs/abc?view=home&room=other", "abc", "/docs/abc"],
  ["https://service.test/favorites/?room=other", "", "/favorites"],
  ["https://service.test/sheets/abc", "abc", "/sheets/abc"],
  ["https://service.test/folders/" + "a".repeat(32), "", "/folders/" + "a".repeat(32)],
  ...["favorites", "trash", "recent"].map((view) => [
    `https://service.test/${view}`,
    "",
    `/${view}`,
  ]),
])("page paths resolve without hashes: %s", async (url, room, path) => {
  const { browser, replaceState } = browserAt(url);
  const session = await createWorkspaceSession(browser);
  expect(session.room).toBe(room);
  expect(session.nodeId).toBe(room ? workspaceNodeId(room) : 0);
  expect(replaceState).toHaveBeenCalledWith(null, "", path);
});

test("existing visitor identity and unrelated query parameters survive startup", async () => {
  const { browser, values, replaceState } = browserAt(
    "https://service.test/?room=existing&tab=notes",
  );
  values.set("tongge-native-user", "42");
  values.set("tongge-name", " 林晓 ");
  const session = await createWorkspaceSession(browser);
  expect(session.userId).toBe(42);
  expect(session.name).toBe("林晓");
  expect(session.me.user.name).toBe("林晓");
  expect(replaceState).toHaveBeenCalledWith(null, "", "/sheets/existing?tab=notes");
});

test("new visitors retain their session identity across reloads", async () => {
  const { browser } = browserAt("https://service.test/?room=existing");
  const first = await createWorkspaceSession(browser);
  expect(first.userId).toBe(124);
  expect(first.name).toBe("访客124");
  expect((await createWorkspaceSession(browser)).userId).toBe(first.userId);
});

test("room transport preserves request headers and reads updated display names", async () => {
  const { browser } = browserAt("https://service.test/?room=existing");
  const transport = vi.mocked(browser.fetch);
  const session = await createWorkspaceSession(browser);
  installWorkspaceTransport(browser, session);
  const request = new Request("https://service.test/api/sheets/1", {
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
  const { browser } = browserAt("https://service.test/?room=existing");
  const transport = vi.mocked(browser.fetch);
  installWorkspaceTransport(browser, await createWorkspaceSession(browser));
  const init = { headers: { "X-Custom": "kept" } };
  for (const url of ["/assets/app.js", "https://external.test/api/items"]) {
    await browser.fetch(url, init);
    expect(transport).toHaveBeenLastCalledWith(url, init);
  }
});

test("WebSocket room identity, existing query and protocols are preserved", async () => {
  const { browser } = browserAt("https://service.test/?room=existing");
  const session = await createWorkspaceSession(browser);
  installWorkspaceTransport(browser, session);
  session.name = "协作者";
  const socket = new browser.WebSocket("wss://service.test/api/sheets/1/ws?token=kept", [
    "protocol",
  ]);
  const url = new URL(String(socket.url));
  expect(url.searchParams.get("room")).toBe("existing");
  expect(url.searchParams.get("name")).toBe("协作者");
  expect(url.searchParams.get("userId")).toBe(String(session.userId));
  expect(url.searchParams.get("token")).toBe("kept");
  expect((socket as unknown as { protocols: string[] }).protocols).toEqual(["protocol"]);
  const other = new browser.WebSocket("wss://service.test/sync?room=legacy");
  expect(new URL(String(other.url)).searchParams.get("room")).toBe("legacy");
});

test("independent tabs and later browser sessions share identity and avatar color across rooms", async () => {
  const shared = new Map<string, string>();
  const firstTab = browserAt("https://service.test/?room=first", shared, 123);
  const first = await createWorkspaceSession(firstTab.browser);
  const secondTab = browserAt("https://service.test/?room=second", shared, 987654);
  const second = await createWorkspaceSession(secondTab.browser);
  expect(first.userId).toBe(second.userId);
  expect(first.nodeId).not.toBe(second.nodeId);
  expect(firstTab.sessionValues).not.toBe(secondTab.sessionValues);
  expect(colorFor(first.userId - 1)).toBe(colorFor(second.userId - 1));
  expect(
    (await createWorkspaceSession(browserAt("https://service.test/", shared, 999).browser)).userId,
  ).toBe(first.userId);
});

test("previous tab identity migrates once and cannot overwrite the shared browser identity", async () => {
  const { browser, values, sessionValues } = browserAt("https://service.test/?room=existing");
  sessionValues.set("tongge-native-user", "42");
  expect((await createWorkspaceSession(browser)).userId).toBe(42);
  expect(values.get("tongge-native-user")).toBe("42");
  sessionValues.set("tongge-native-user", "99");
  expect((await createWorkspaceSession(browser)).userId).toBe(42);
  expect(sessionValues.get("tongge-native-user")).toBe("42");
});

test.each(["0", "-1", "NaN", "Infinity", "2.5", "2000000001"])(
  "invalid stored identity %s is replaced",
  async (value) => {
    const { browser, values, sessionValues } = browserAt("https://service.test/?room=existing");
    values.set("tongge-native-user", value);
    sessionValues.set("tongge-native-user", value);
    expect((await createWorkspaceSession(browser)).userId).toBe(124);
    expect(values.get("tongge-native-user")).toBe("124");
  },
);

test("simultaneous first tabs serialize identity creation through the shared browser lock", async () => {
  const shared = new Map<string, string>();
  const tabs = [
    browserAt("https://service.test/?room=first", shared, 10),
    browserAt("https://service.test/?room=second", shared, 20),
  ];
  let queue: Promise<unknown> = Promise.resolve();
  const request = vi.fn((_name: string, callback: () => number) => {
    const result = queue.then(callback);
    queue = result;
    return result;
  });
  for (const tab of tabs)
    Object.defineProperty(tab.browser, "navigator", { value: { locks: { request } } });
  const [first, second] = await Promise.all(
    tabs.map(({ browser }) => createWorkspaceSession(browser)),
  );
  expect(first.userId).toBe(second.userId);
  expect(request.mock.calls.map(([name]) => name)).toEqual([
    "workspace-guest-identity",
    "workspace-guest-identity",
  ]);
});
