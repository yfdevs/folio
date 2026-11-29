import type { ResourceAccessStatus, ResourceKind, WorkbenchResource } from "@folio/ui/workbench";
import { resourceKey } from "@folio/ui/workbench";
const ownerStorageKey = (userId: number) => `folio-resource-owner-keys-v1:${userId}`;
function readKeys(userId: number): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(ownerStorageKey(userId)) || "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}
async function request(path: string, payload: unknown, ownerKey?: string, signal?: AbortSignal) {
  const response = await fetch(path, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(ownerKey ? { "X-Folio-Owner-Key": ownerKey } : {}),
    },
    body: JSON.stringify(payload),
  });
  const value = await response.json();
  if (!response.ok)
    throw new Error(typeof value.message === "string" ? value.message : "资源操作失败");
  return value;
}
export async function registerResource(userId: number, room: string, kind: ResourceKind) {
  const result = await request("/api/resources", { userId, room, kind });
  const keys = readKeys(userId);
  keys[resourceKey({ room, kind })] = result.ownerKey;
  localStorage.setItem(ownerStorageKey(userId), JSON.stringify(keys));
}
export async function loadResourceAccess(
  userId: number,
  resources: WorkbenchResource[],
  signal?: AbortSignal,
): Promise<Record<string, ResourceAccessStatus>> {
  const keys = readKeys(userId);
  const result = await request(
    "/api/resources/status",
    {
      resources: resources.map(({ room, kind }) => ({
        room,
        kind,
        ownerKey: keys[resourceKey({ room, kind })],
      })),
    },
    undefined,
    signal,
  );
  return Object.fromEntries(
    result.resources.map((item: ResourceAccessStatus & { room: string; kind: ResourceKind }) => [
      resourceKey(item),
      item,
    ]),
  );
}
export async function manageResource(
  userId: number,
  item: WorkbenchResource,
  action: "trash" | "restore",
): Promise<ResourceAccessStatus> {
  const ownerKey = readKeys(userId)[resourceKey(item)];
  if (!ownerKey) throw new Error("无法验证此资源的所有者凭证");
  return request(
    `/api/resources/${item.kind}/${encodeURIComponent(item.room)}/${action}`,
    {},
    ownerKey,
  );
}
