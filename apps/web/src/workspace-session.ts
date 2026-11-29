import { workspaceNodeId } from "@folio/core";
import type { Me } from "@folio/ui/types";
const USER_STORAGE_KEY = "tongge-native-user";
function validUserId(value: string | null): number | undefined {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2000000000 ? id : undefined;
}
async function resolveUserId(browser: Window): Promise<number> {
  const restore = () => {
    const id =
      validUserId(browser.localStorage.getItem(USER_STORAGE_KEY)) ??
      validUserId(browser.sessionStorage.getItem(USER_STORAGE_KEY)) ??
      (browser.crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
    browser.localStorage.setItem(USER_STORAGE_KEY, String(id));
    browser.sessionStorage.setItem(USER_STORAGE_KEY, String(id));
    return id;
  };
  const locks = browser.navigator?.locks;
  return locks ? locks.request("workspace-guest-identity", restore) : restore();
}
/** Clean document paths are the public entry points. Legacy identifiers remain internal adapters. */
export async function createWorkspaceSession(browser: Window) {
  const params = new URLSearchParams(browser.location.search);
  const cleanPath = browser.location.pathname.replace(/\/+$/, "") || "/";
  const path = browser.location.pathname.match(/^\/(docs|sheets)\/([\w-]{1,64})\/?$/);
  const folderId = browser.location.pathname.match(/^\/folders\/([a-f0-9]{32})\/?$/)?.[1] ?? null;
  const shared = browser.location.hash.match(/^#\/[spd]\/([\w-]{1,64})$/)?.[1];
  const directory = !!folderId || ["/favorites", "/trash", "/recent"].includes(cleanPath);
  let room = path?.[2] || (directory ? "" : params.get("room") || shared || "");
  if (!/^[\w-]{1,64}$/.test(room) || (!path && params.get("view") === "home")) room = "";
  const kind: "doc" | "sheet" =
    path?.[1] === "docs" ||
    (!path && (params.get("tool") === "doc" || browser.location.hash.startsWith("#/d/")))
      ? "doc"
      : "sheet";
  const home = !room;
  const homeView =
    cleanPath === "/favorites"
      ? ("starred" as const)
      : cleanPath === "/trash"
        ? ("trash" as const)
        : cleanPath === "/recent"
          ? ("recent" as const)
          : ("all" as const);
  const createKind = home && params.get("tool") === "doc" ? ("doc" as const) : undefined;
  const legacy = !!room && (!path || !/^[a-f0-9]{32}$/.test(room));
  params.delete("room");
  params.delete("tool");
  params.delete("view");
  const pathname = home
    ? folderId
      ? `/folders/${folderId}`
      : homeView === "all"
        ? "/"
        : homeView === "starred"
          ? "/favorites"
          : `/${homeView}`
    : `/${kind === "doc" ? "docs" : "sheets"}/${encodeURIComponent(room)}`;
  browser.history.replaceState(null, "", `${pathname}${params.size ? `?${params}` : ""}`);
  const nodeId = room ? workspaceNodeId(room) : 0;
  const userId = await resolveUserId(browser);
  const savedName = browser.localStorage.getItem("tongge-name")?.trim();
  const name = savedName || `访客${String(userId).slice(-3)}`;
  const me: Me = {
    user: {
      id: userId,
      name,
      email: `visitor-${userId}@local.invalid`,
      createdAt: new Date().toISOString(),
    },
    workspaces: [{ id: 1, name: "共享空间", ownerId: userId }],
  };
  return {
    room,
    nodeId,
    userId,
    savedName,
    name,
    me,
    home,
    kind,
    folderId,
    legacy,
    createKind,
    homeView,
  };
}
export type WorkspaceSession = Awaited<ReturnType<typeof createWorkspaceSession>>;
