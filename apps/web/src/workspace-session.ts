import { workspaceNodeId } from "@folio/core";
import type { Me } from "@folio/ui/types";

/** Retain storage keys and shared-link formats used by existing rooms. */
export function createWorkspaceSession(browser: Window) {
  const params = new URLSearchParams(browser.location.search);
  const shared = browser.location.hash.match(/^#\/[sp]\/([\w-]{1,64})$/)?.[1];
  let room = params.get("room") || shared;
  if (!room || !/^[-\w]{1,64}$/.test(room)) room = browser.crypto.randomUUID();
  params.set("room", room);
  browser.history.replaceState(null, "", `?${params}${browser.location.hash}`);
  const nodeId = workspaceNodeId(room);
  const userId =
    Number(browser.sessionStorage.getItem("tongge-native-user")) ||
    (browser.crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
  browser.sessionStorage.setItem("tongge-native-user", String(userId));
  const savedName = browser.localStorage.getItem("tongge-name")?.trim();
  const name = savedName || `访客${String(userId).slice(-3)}`;
  const me: Me = {
    user: {
      id: userId,
      name,
      email: `visitor-${userId}@local.invalid`,
      createdAt: new Date().toISOString(),
    },
    workspaces: [{ id: 1, name: "本地协作空间", ownerId: userId }],
  };

  return { room, nodeId, userId, savedName, name, me };
}

export type WorkspaceSession = ReturnType<typeof createWorkspaceSession>;
