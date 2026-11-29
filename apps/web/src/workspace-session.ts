import { workspaceNodeId } from "@folio/core";
import type { Me } from "@folio/ui/types";

const USER_STORAGE_KEY = "tongge-native-user";

function validUserId(value: string | null): number | undefined {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 && id <= 2000000000 ? id : undefined;
}

/** Browser identity is shared; each WebSocket remains a separate tab connection. */
async function resolveUserId(browser: Window): Promise<number> {
  const restore = () => {
    const id =
      validUserId(browser.localStorage.getItem(USER_STORAGE_KEY)) ??
      validUserId(browser.sessionStorage.getItem(USER_STORAGE_KEY)) ??
      (browser.crypto.getRandomValues(new Uint32Array(1))[0] % 2000000000) + 1;
    browser.localStorage.setItem(USER_STORAGE_KEY, String(id));
    // Keep previous tabs/clients compatible when migrating their per-tab identity.
    browser.sessionStorage.setItem(USER_STORAGE_KEY, String(id));
    return id;
  };
  // Serialize first-time creation when two tabs open at once on the same origin.
  const locks = browser.navigator?.locks;
  return locks ? locks.request("workspace-guest-identity", restore) : restore();
}

/** Retain storage keys and shared-link formats used by existing rooms. */
export async function createWorkspaceSession(browser: Window) {
  const params = new URLSearchParams(browser.location.search);
  const shared = browser.location.hash.match(/^#\/[spd]\/([\w-]{1,64})$/)?.[1];
  let room = params.get("room") || shared;
  if (!room && params.get("tool") !== "doc") params.set("view", "home");
  if (!room || !/^[-\w]{1,64}$/.test(room)) room = browser.crypto.randomUUID();
  params.set("room", room);
  browser.history.replaceState(null, "", `?${params}${browser.location.hash}`);
  const nodeId = workspaceNodeId(room);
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
    workspaces: [{ id: 1, name: "本地协作空间", ownerId: userId }],
  };

  return { room, nodeId, userId, savedName, name, me };
}

export type WorkspaceSession = Awaited<ReturnType<typeof createWorkspaceSession>>;
