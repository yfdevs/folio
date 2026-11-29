import type { DriveItem, DriveKind, DrivePage, DriveQuery } from "@folio/core";
import type { Client } from "./index";
import { createClient } from "./index";
import type { ConnectionOptions } from "./types";
import { createRequest } from "./transport";

export type { DriveItem, DriveKind, DrivePage, DriveQuery } from "@folio/core";
export interface DriveClientOptions extends ConnectionOptions {
  /** The embedding process receives its own management capability automatically. Never expose it to a web page. */
  managementKey?: string;
  /** Optional mutable capability store, for remote clients which create and manage their own documents. */
  ownerKeys?: Record<string, string>;
}
export function createDriveClient(options: DriveClientOptions) {
  const keys = options.ownerKeys ?? {};
  const request = createRequest(
    options,
    options.managementKey ? { "X-Management-Key": options.managementKey } : {},
  );
  const path = (id: string) => {
    if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("文档标识无效");
    return `/api/drive/items/${id}`;
  };
  return {
    list: (query: DriveQuery = {}) =>
      request<DrivePage>("/api/drive/query", "POST", { ...query, ownerKeys: keys }),
    get: async (id: string) =>
      (
        await request<{ item: DriveItem }>(path(id), "GET", undefined, {
          "X-Owner-Key": keys[id] ?? "",
        })
      ).item,
    create: async (input: { kind: DriveKind; name: string; parentId?: string | null }) => {
      const result = await request<{ item: DriveItem; ownerKey: string }>(
        "/api/drive/items",
        "POST",
        input,
      );
      keys[result.item.id] = result.ownerKey;
      return result.item;
    },
    rename: async (id: string, name: string, expectedRevision?: number) =>
      (
        await request<{ item: DriveItem }>(path(id), "PATCH", {
          name,
          expectedRevision,
          ownerKeys: keys,
        })
      ).item,
    move: async (id: string, parentId: string | null, expectedRevision?: number) =>
      (
        await request<{ item: DriveItem }>(path(id), "PATCH", {
          parentId,
          expectedRevision,
          ownerKeys: keys,
        })
      ).item,
    setStarred: async (id: string, starred: boolean) =>
      (await request<{ item: DriveItem }>(`${path(id)}/star`, "POST", { starred, ownerKeys: keys }))
        .item,
    recordVisit: async (id: string) =>
      (await request<{ item: DriveItem }>(`${path(id)}/visit`, "POST", { ownerKeys: keys })).item,
    trash: async (id: string) =>
      (await request<{ item: DriveItem }>(`${path(id)}/trash`, "POST", { ownerKeys: keys })).item,
    restore: async (id: string) =>
      (await request<{ item: DriveItem }>(`${path(id)}/restore`, "POST", { ownerKeys: keys })).item,
    openWorkbook: async (id: string): Promise<Client> => {
      const { item } = await request<{ item: DriveItem }>(path(id));
      if (item.kind !== "sheet") throw new Error("该文档不是电子表格");
      return createClient({ ...options, documentId: id });
    },
  };
}
export type DriveClient = ReturnType<typeof createDriveClient>;
