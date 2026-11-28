import { createRoot } from "react-dom/client";
import { workspaceNodeId } from "@folio/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SheetPage } from "@folio/ui";
import { AskHost, askText } from "@folio/ui/dialogs";
import { useEffect, useState } from "react";
import { installOfflineAutoSync } from "@folio/ui/offline";
import type { Me } from "@folio/ui/types";
import { normalizeGuestName } from "./guest-identity";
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
const savedName = localStorage.getItem("tongge-name")?.trim();
let name = savedName || `访客${String(userId).slice(-3)}`;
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
async function requestName(initial = name) {
  const entered = await askText(
    "设置你的显示名称",
    "输入名称，方便协作者认出你（最多 20 字）",
    initial,
  );
  const next = normalizeGuestName(entered || "");
  if (next) {
    name = next;
    localStorage.setItem("tongge-name", next);
  }
  return name;
}

function Workspace() {
  const [displayName, setDisplayName] = useState(name);
  const [ready, setReady] = useState(Boolean(savedName));
  useEffect(() => {
    if (!savedName) {
      void requestName("").then((next) => {
        setDisplayName(next);
        setReady(true);
      });
    }
  }, []);
  return (
    <>
      {ready && (
        <SheetPage
          sheetId={nodeId}
          me={{ ...me, user: { ...me.user, name: displayName } }}
          onEditName={() => {
            void requestName().then(setDisplayName);
          }}
        />
      )}
      <AskHost />
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <Workspace />
  </QueryClientProvider>,
);
