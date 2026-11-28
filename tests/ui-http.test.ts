import { afterEach, expect, test, vi } from "vite-plus/test";
import { ApiError, request } from "../packages/ui/src/lib/http";
import { ApiError as PublicApiError } from "../packages/ui/src/lib/api";
import { sheetHistoryApi } from "../packages/ui/src/lib/sheet-history-api";

afterEach(() => vi.unstubAllGlobals());

test("JSON transport preserves credentials, custom headers and cancellation", async () => {
  const transport = vi.fn(async () => Response.json({ saved: true }));
  vi.stubGlobal("fetch", transport);
  const controller = new AbortController();
  expect(
    await request("PATCH", "/api/example", { raw: "中文" }, controller.signal, { "X-User": "42" }),
  ).toEqual({ saved: true });
  expect(transport).toHaveBeenCalledWith("/api/example", {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-User": "42" },
    body: JSON.stringify({ raw: "中文" }),
    signal: controller.signal,
  });
});

test("bodyless and 204 responses require no JSON payload", async () => {
  const transport = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", transport);
  expect(
    await request("DELETE", "/api/example", undefined, undefined, { "X-User": "42" }),
  ).toBeUndefined();
  expect(transport).toHaveBeenCalledWith(
    "/api/example",
    expect.objectContaining({ headers: { "X-User": "42" }, body: undefined }),
  );
});

test("all API modules share error identity and preserve server conflict details", async () => {
  const payload = { error: "conflict", message: "版本冲突", currentRevision: 9 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(payload, { status: 409 })),
  );
  expect(PublicApiError).toBe(ApiError);
  await expect(request("PATCH", "/api/example", {})).rejects.toMatchObject({
    status: 409,
    code: "conflict",
    message: "版本冲突",
    details: payload,
  });
});

test("non JSON HTTP errors retain status and status text; network failures propagate", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("unavailable", { status: 503, statusText: "Unavailable" })),
  );
  await expect(request("GET", "/api/example")).rejects.toMatchObject({
    status: 503,
    code: "error",
    message: "Unavailable",
    details: {},
  });
  const failure = new TypeError("Failed to fetch");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw failure;
    }),
  );
  await expect(request("GET", "/api/example")).rejects.toBe(failure);
});

test("history requests keep their protocol headers through the shared transport", async () => {
  const transport = vi.fn(async () => Response.json({ versions: [] }));
  vi.stubGlobal("fetch", transport);
  const signal = new AbortController().signal;
  await expect(sheetHistoryApi.listVersions(7, 42, signal)).resolves.toEqual({ versions: [] });
  expect(transport).toHaveBeenCalledWith(
    "/api/sheets/7/versions",
    expect.objectContaining({
      method: "GET",
      signal,
      headers: { "X-Jiange-User-Id": "42", "X-Jiange-Sheet-Version": "1" },
    }),
  );
  await sheetHistoryApi.createVersion(7, 42, "保存点");
  expect(transport).toHaveBeenLastCalledWith(
    "/api/sheets/7/versions",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ label: "保存点" }),
      headers: {
        "Content-Type": "application/json",
        "X-Jiange-User-Id": "42",
        "X-Jiange-Sheet-Version": "1",
      },
    }),
  );
});
