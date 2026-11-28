import { createRoot } from "react-dom/client";
import { workspaceNodeId } from "@folio/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SheetPage } from "@folio/ui";
import { AskHost } from "@folio/ui/dialogs";
import { installOfflineAutoSync } from "@folio/ui/offline";
import type { Me } from "@folio/ui/types";
import "./styles.css";

const params = new URLSearchParams(location.search);
const shared = location.hash.match(/^#\/[sp]\/([\w-]{1,64})$/)?.[1];
let room = params.get("room") || shared;
if (!room || !/^[-\w]{1,64}$/.test(room)) room = crypto.randomUUID();
params.set("room", room);
history.replaceState(null, "", `?${params}${location.hash}`);
const nodeId = workspaceNodeId(room);
const userId =
  Number(sessionStorage.getItem("tongge-native-user")) ||
  (crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
sessionStorage.setItem("tongge-native-user", String(userId));
const name = localStorage.getItem("tongge-name") || `访客${String(userId).slice(-3)}`;
const me: Me = {
  user: {
    id: userId,
    name,
    email: `visitor-${userId}@local.invalid`,
    createdAt: new Date().toISOString(),
  },
  workspaces: [{ id: 1, name: "本地协作空间", ownerId: userId }],
};

// Application-level room transport; UI components are maintained in packages/ui.
const nativeFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (
    new URL(url, location.href).origin === location.origin &&
    new URL(url, location.href).pathname.startsWith("/api/")
  ) {
    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined),
    );
    headers.set("X-Tongge-Room", room!);
    headers.set("X-Tongge-Name", encodeURIComponent(name));
    return nativeFetch(input, { ...init, headers });
  }
  return nativeFetch(input, init);
};
const NativeWebSocket = window.WebSocket;
window.WebSocket = class extends NativeWebSocket {
  constructor(url: string | URL, protocols?: string | string[]) {
    const target = new URL(String(url), location.href);
    if (target.pathname.startsWith("/api/")) {
      target.searchParams.set("room", room!);
      target.searchParams.set("userId", String(userId));
      target.searchParams.set("name", name);
    }
    super(target, protocols);
  }
};
const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
installOfflineAutoSync();
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <SheetPage sheetId={nodeId} me={me} />
    <AskHost />
  </QueryClientProvider>,
);
