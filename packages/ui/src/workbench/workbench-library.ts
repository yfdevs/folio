export interface ResourceAccessStatus {
  managed: boolean;
  canManage: boolean;
  deletedAt?: string;
}
export type ResourceKind = "doc" | "sheet";
export interface WorkbenchResource {
  room: string;
  kind: ResourceKind;
  title: string;
  openedAt: number;
  updatedAt: number;
  starred: boolean;
}
export const libraryKey = (userId: number) => `folio-workbench-v1:${userId}`;
export const resourceKey = (item: Pick<WorkbenchResource, "room" | "kind">) =>
  `${item.kind}:${item.room}`;
export function resourceHref(room: string, kind: ResourceKind) {
  return `?room=${encodeURIComponent(room)}${kind === "doc" ? "&tool=doc" : ""}#/${kind === "doc" ? "d" : "s"}/${encodeURIComponent(room)}`;
}
export function readLibrary(
  storage: Pick<Storage, "getItem">,
  userId: number,
): WorkbenchResource[] {
  try {
    const raw: unknown = JSON.parse(storage.getItem(libraryKey(userId)) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (item): item is WorkbenchResource =>
          !!item &&
          typeof item === "object" &&
          typeof item.room === "string" &&
          /^[\w-]{1,64}$/.test(item.room) &&
          ["doc", "sheet"].includes(item.kind) &&
          typeof item.title === "string" &&
          Number.isFinite(item.openedAt) &&
          Number.isFinite(item.updatedAt) &&
          typeof item.starred === "boolean",
      )
      .slice(0, 500);
  } catch {
    return [];
  }
}
export function recordResource(
  items: WorkbenchResource[],
  room: string,
  kind: ResourceKind,
  title: string,
  visit = false,
  now = Date.now(),
) {
  const previous = items.find((item) => item.room === room && item.kind === kind);
  const next: WorkbenchResource = {
    room,
    kind,
    title: title.trim() || (kind === "doc" ? "未命名文档" : "未命名表格"),
    openedAt: visit ? now : (previous?.openedAt ?? now),
    updatedAt: previous?.title === title ? previous.updatedAt : now,
    starred: previous?.starred ?? false,
  };
  return [next, ...items.filter((item) => resourceKey(item) !== resourceKey(next))]
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, 500);
}
export function filterResources(
  items: WorkbenchResource[],
  query: string,
  kind: ResourceKind | "all",
  starred = false,
) {
  const search = query.trim().toLocaleLowerCase();
  return items.filter(
    (item) =>
      (kind === "all" || item.kind === kind) &&
      (!starred || item.starred) &&
      item.title.toLocaleLowerCase().includes(search),
  );
}
