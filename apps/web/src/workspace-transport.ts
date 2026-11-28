import type { WorkspaceSession } from "./workspace-session";

/** Install once before UI requests; read the current display name on every call. */
export function installWorkspaceTransport(
  browser: Window & typeof globalThis,
  session: WorkspaceSession,
) {
  const nativeFetch = browser.fetch.bind(browser);
  browser.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (
      new URL(url, browser.location.href).origin === browser.location.origin &&
      new URL(url, browser.location.href).pathname.startsWith("/api/")
    ) {
      const headers = new Headers(
        init?.headers || (input instanceof Request ? input.headers : undefined),
      );
      headers.set("X-Tongge-Room", session.room);
      headers.set("X-Tongge-Name", encodeURIComponent(session.name));
      return nativeFetch(input, { ...init, headers });
    }
    return nativeFetch(input, init);
  };
  const NativeWebSocket = browser.WebSocket;
  browser.WebSocket = class extends NativeWebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      const target = new URL(String(url), browser.location.href);
      if (target.pathname.startsWith("/api/")) {
        target.searchParams.set("room", session.room);
        target.searchParams.set("userId", String(session.userId));
        target.searchParams.set("name", session.name);
      }
      super(target, protocols);
    }
  };
}
