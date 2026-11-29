import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { body, BridgeError, json } from "../http/workspace";
import { validRoom } from "../workspace/identity";
import type { DriveItem, DriveKind, DriveQuery } from "@folio/core";

type Kind = DriveKind;
interface ResourceRecord {
  kind: Kind;
  room: string;
  ownerId: number;
  ownerHash: string;
  createdAt: string;
  deletedAt?: string;
  name?: string;
  parentId?: string | null;
  revision?: number;
  updatedAt?: string;
  creatorName?: string;
  starredBy?: number[];
  visits?: Record<string, string>;
  trashBatch?: string;
}
export interface ResourceContent {
  read(kind: "doc" | "sheet", id: string): { name: string; updatedAt: string };
  create(kind: "doc" | "sheet", id: string, name: string): void;
  rename(kind: "doc" | "sheet", id: string, name: string): void;
}
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const validKind = (kind: unknown): kind is Kind => kind === "doc" || kind === "sheet";

/** Management capabilities stay in this private index, never in a shared Y.Doc or URL. */
export function createResourceApi(
  dataDir: string,
  onTrash: (kind: Kind, room: string) => void,
  content?: ResourceContent,
) {
  const managementKey = randomBytes(32).toString("base64url");
  const path = resolve(dataDir, ".resources.json");
  const records = new Map<string, ResourceRecord>(
    existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [],
  );
  const key = (kind: Kind, room: string) => `${kind}:${room}`;
  const save = () => {
    writeFileSync(`${path}.tmp`, JSON.stringify([...records]));
    renameSync(`${path}.tmp`, path);
  };
  const owns = (record: ResourceRecord | undefined, secret: unknown) =>
    !!record &&
    /^[a-f0-9]{64}$/.test(record.ownerHash) &&
    typeof secret === "string" &&
    secret.length <= 128 &&
    timingSafeEqual(Buffer.from(record.ownerHash, "hex"), Buffer.from(hash(secret), "hex"));
  function assertAccessible(kind: Kind, room: string) {
    if (records.get(key(kind, room))?.deletedAt)
      throw new BridgeError(410, "resource_deleted", "此资源已移至回收站");
  }
  function status(kind: Kind, room: string, secret: unknown) {
    const record = records.get(key(kind, room));
    return {
      kind,
      room,
      managed: !!record?.ownerHash,
      canManage: owns(record, secret),
      deletedAt: record?.deletedAt,
    };
  }
  const publicId = (record: ResourceRecord) => hash(key(record.kind, record.room)).slice(0, 32);
  function find(id: string) {
    const record = [...records.values()].find((item) => publicId(item) === id);
    if (!record) throw new BridgeError(404, "document_not_found", "文档或文件夹不存在");
    return record;
  }
  function resolveId(kind: "doc" | "sheet", id: string) {
    return (
      [...records.values()].find((record) => record.kind === kind && publicId(record) === id)
        ?.room ?? id
    );
  }
  function contentId(id: string, kind: "doc" | "sheet") {
    const record = find(id);
    if (record.kind !== kind) throw new BridgeError(400, "invalid_document_type", "文档类型不匹配");
    assertAccessible(record.kind, record.room);
    return record.room;
  }
  function discover() {
    if (!content) return;
    let changed = false;
    for (const filename of readdirSync(dataDir)) {
      const match = filename.match(/^(doc\.)?([\w-]{1,64})\.bin$/);
      if (!match) continue;
      const kind = match[1] ? "doc" : "sheet",
        room = match[2];
      if (records.has(key(kind, room))) continue;
      try {
        const meta = content.read(kind, room);
        records.set(key(kind, room), {
          kind,
          room,
          ownerId: 0,
          ownerHash: "",
          name: meta.name,
          createdAt: meta.updatedAt,
          updatedAt: meta.updatedAt,
          parentId: null,
          revision: 1,
          creatorName: "历史文档",
        });
        changed = true;
      } catch {
        /* An unreadable legacy file is left untouched. */
      }
    }
    if (changed) save();
  }
  const cleanName = (value: unknown) => {
    if (typeof value !== "string" || !value.trim() || value.trim().length > 120)
      throw new BridgeError(400, "invalid_name", "名称需为 1–120 个字");
    return value.trim();
  };
  function parent(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") throw new BridgeError(400, "invalid_parent", "文件夹无效");
    const folder = find(value);
    if (folder.kind !== "folder" || folder.deletedAt)
      throw new BridgeError(400, "invalid_parent", "目标文件夹不存在或已删除");
    return value;
  }
  function canManage(
    record: ResourceRecord,
    req: IncomingMessage,
    payload: Record<string, unknown>,
  ) {
    if (
      typeof req.headers["x-management-key"] === "string" &&
      hash(req.headers["x-management-key"]) === hash(managementKey)
    )
      return true;
    const keys = payload.ownerKeys as Record<string, unknown> | undefined;
    return owns(
      record,
      req.headers["x-owner-key"] ??
        keys?.[publicId(record)] ??
        keys?.[key(record.kind, record.room)],
    );
  }
  function item(
    record: ResourceRecord,
    req: IncomingMessage,
    payload: Record<string, unknown>,
  ): DriveItem {
    const userId = Number(req.headers["x-user-id"]) || 1;
    let meta = {
      name:
        record.name ||
        (record.kind === "folder"
          ? "未命名文件夹"
          : record.kind === "doc"
            ? "未命名文档"
            : "未命名表格"),
      updatedAt: record.updatedAt || record.createdAt,
    };
    if (
      record.kind !== "folder" &&
      content &&
      existsSync(resolve(dataDir, `${record.kind === "doc" ? "doc." : ""}${record.room}.bin`))
    ) {
      try {
        meta = content.read(record.kind, record.room);
      } catch {
        /* Retain index metadata if content is unavailable. */
      }
    }
    return {
      id: publicId(record),
      name: meta.name,
      kind: record.kind,
      parentId: record.parentId ?? null,
      revision: record.revision ?? 1,
      createdAt: record.createdAt,
      updatedAt: meta.updatedAt,
      creatorName: record.creatorName || (record.ownerId ? "空间成员" : "历史文档"),
      starred: record.starredBy?.includes(userId) ?? false,
      lastOpenedAt: record.visits?.[String(userId)],
      deletedAt: record.deletedAt,
      canManage: canManage(record, req, payload),
    };
  }
  function descendants(record: ResourceRecord) {
    const result = [record];
    for (let i = 0; i < result.length; i++) {
      const id = publicId(result[i]);
      for (const child of records.values()) if (child.parentId === id) result.push(child);
    }
    return result;
  }
  async function handleDrive(req: IncomingMessage, res: ServerResponse, requestUrl: string) {
    try {
      discover();
      const url = new URL(requestUrl, "http://localhost"),
        payload = await body(req);
      if (url.pathname === "/api/drive/resolve" && req.method === "GET") {
        const kind = url.searchParams.get("kind"),
          id = url.searchParams.get("id") || "";
        if (!validKind(kind) || !validRoom(id))
          throw new BridgeError(400, "invalid_document", "文档链接无效");
        const record =
          records.get(key(kind, id)) ??
          [...records.values()].find((entry) => entry.kind === kind && publicId(entry) === id);
        if (!record) throw new BridgeError(404, "document_not_found", "文档不存在");
        assertAccessible(record.kind, record.room);
        return json(res, { item: item(record, req, payload) });
      }
      if (
        (url.pathname === "/api/drive/items" && req.method === "GET") ||
        (url.pathname === "/api/drive/query" && req.method === "POST")
      ) {
        const query = (
          req.method === "GET" ? Object.fromEntries(url.searchParams) : payload
        ) as DriveQuery;
        const offset = Number(query.offset ?? 0),
          limit = Number(query.limit ?? 100);
        if (
          !Number.isSafeInteger(offset) ||
          offset < 0 ||
          !Number.isSafeInteger(limit) ||
          limit < 1 ||
          limit > 1000
        )
          throw new BridgeError(400, "invalid_page", "分页参数无效");
        if (
          (query.view && !["all", "starred", "recent", "trash"].includes(query.view)) ||
          (query.kind && !["doc", "sheet", "folder"].includes(query.kind))
        )
          throw new BridgeError(400, "invalid_query", "查询类型无效");
        const recursive = query.recursive === true || String(query.recursive) === "true";
        const includeTrashed =
          query.includeTrashed === true || String(query.includeTrashed) === "true";
        const needle = String(query.query ?? "")
          .trim()
          .toLocaleLowerCase();
        let items = [...records.values()]
          .map((record) => item(record, req, payload))
          .filter((entry) => {
            if (entry.deletedAt && !entry.canManage) return false;
            if (query.view === "trash" ? !entry.deletedAt : !includeTrashed && !!entry.deletedAt)
              return false;
            if (
              (query.view === "starred" && !entry.starred) ||
              (query.view === "recent" && !entry.lastOpenedAt)
            )
              return false;
            if (!recursive && entry.parentId !== (query.parentId || null)) return false;
            return (
              (!query.kind || entry.kind === query.kind) &&
              (!needle || entry.name.toLocaleLowerCase().includes(needle))
            );
          });
        items = items.sort((a, b) =>
          query.view === "recent"
            ? (b.lastOpenedAt ?? "").localeCompare(a.lastOpenedAt ?? "")
            : Number(b.kind === "folder") - Number(a.kind === "folder") ||
              b.updatedAt.localeCompare(a.updatedAt) ||
              a.id.localeCompare(b.id),
        );
        return json(res, {
          items: items.slice(offset, offset + limit),
          total: items.length,
          offset,
          limit,
        });
      }
      if (url.pathname === "/api/drive/items" && req.method === "POST") {
        if (!["doc", "sheet", "folder"].includes(String(payload.kind)))
          throw new BridgeError(400, "invalid_kind", "文档类型无效");
        const kind = payload.kind as Kind,
          name = cleanName(payload.name),
          room = randomUUID(),
          stamp = new Date().toISOString();
        const record: ResourceRecord = {
          kind,
          room,
          ownerId: Number(req.headers["x-user-id"]) || 1,
          ownerHash: "",
          name,
          parentId: parent(payload.parentId),
          revision: 1,
          createdAt: stamp,
          updatedAt: stamp,
          creatorName: decodeURIComponent(String(req.headers["x-user-name"] || "空间成员")).slice(
            0,
            30,
          ),
        };
        const ownerKey = randomBytes(32).toString("base64url");
        record.ownerHash = hash(ownerKey);
        if (kind !== "folder") {
          if (!content) throw new BridgeError(503, "content_unavailable", "文档服务不可用");
          content.create(kind, room, name);
        }
        records.set(key(kind, room), record);
        try {
          save();
        } catch (error) {
          records.delete(key(kind, room));
          throw error;
        }
        return json(
          res,
          { item: { ...item(record, req, payload), canManage: true }, ownerKey },
          201,
        );
      }
      const match = url.pathname.match(
        /^\/api\/drive\/items\/([a-f0-9]{32})(?:\/(visit|star|trash|restore))?$/,
      );
      if (!match) throw new BridgeError(404, "not_found", "接口不存在");
      const record = find(match[1]),
        action = match[2];
      if (!action && req.method === "GET") {
        assertAccessible(record.kind, record.room);
        return json(res, { item: item(record, req, payload) });
      }
      if (!action && req.method === "PATCH") {
        assertAccessible(record.kind, record.room);
        if (
          payload.expectedRevision !== undefined &&
          payload.expectedRevision !== (record.revision ?? 1)
        )
          throw new BridgeError(409, "document_conflict", "目录已更新，请刷新后重试");
        if (payload.name === undefined && payload.parentId === undefined)
          throw new BridgeError(400, "invalid_patch", "没有需要修改的内容");
        const next = { ...record };
        if (payload.name !== undefined) next.name = cleanName(payload.name);
        if (payload.parentId !== undefined) {
          if (!canManage(record, req, payload))
            throw new BridgeError(403, "owner_required", "只有所有者可以移动此内容");
          next.parentId = parent(payload.parentId);
          if (
            next.parentId &&
            descendants(record).some((entry) => publicId(entry) === next.parentId)
          )
            throw new BridgeError(400, "folder_cycle", "不能移动到自身或子文件夹");
        }
        next.revision = (record.revision ?? 1) + 1;
        next.updatedAt = new Date().toISOString();
        if (payload.name !== undefined && record.kind !== "folder")
          content?.rename(record.kind, record.room, next.name!);
        records.set(key(record.kind, record.room), next);
        try {
          save();
        } catch (error) {
          records.set(key(record.kind, record.room), record);
          throw error;
        }
        return json(res, { item: item(next, req, payload) });
      }
      if (req.method !== "POST") throw new BridgeError(405, "method_not_allowed", "不支持的操作");
      const previous = structuredClone([...records]);
      const stamp = new Date().toISOString();
      if (action === "visit" || action === "star") {
        assertAccessible(record.kind, record.room);
        const userId = Number(req.headers["x-user-id"]) || 1;
        if (action === "visit") record.visits = { ...record.visits, [String(userId)]: stamp };
        else {
          if (typeof payload.starred !== "boolean")
            throw new BridgeError(400, "invalid_star", "收藏状态无效");
          record.starredBy = [
            ...new Set(
              (record.starredBy ?? [])
                .filter((id) => id !== userId)
                .concat(payload.starred ? [userId] : []),
            ),
          ];
        }
      } else if (action === "trash" || action === "restore") {
        const group =
          action === "trash"
            ? descendants(record).filter((entry) => !entry.deletedAt)
            : record.kind === "folder" && record.trashBatch
              ? descendants(record).filter((entry) => entry.trashBatch === record.trashBatch)
              : [record];
        if (
          !canManage(record, req, payload) ||
          group.some((entry) => !canManage(entry, req, payload))
        )
          throw new BridgeError(403, "owner_required", "此操作包含其他所有者的内容，无法执行");
        if (
          action === "restore" &&
          record.parentId &&
          find(record.parentId).deletedAt &&
          !group.some((entry) => publicId(entry) === record.parentId)
        )
          throw new BridgeError(409, "parent_deleted", "请先恢复上级文件夹");
        const batch = randomUUID();
        for (const entry of group) {
          if (action === "trash") {
            entry.deletedAt = stamp;
            entry.trashBatch = batch;
          } else {
            delete entry.deletedAt;
            delete entry.trashBatch;
          }
          entry.revision = (entry.revision ?? 1) + 1;
        }
      } else throw new BridgeError(404, "not_found", "接口不存在");
      try {
        save();
      } catch (error) {
        records.clear();
        for (const [key, value] of previous) records.set(key, value);
        throw error;
      }
      if (action === "trash")
        for (const entry of descendants(record))
          if (entry.deletedAt === stamp) onTrash(entry.kind, entry.room);
      return json(res, { item: item(record, req, payload) });
    } catch (error) {
      const known = error instanceof BridgeError;
      return json(
        res,
        {
          error: known ? error.code : "drive_error",
          message: known ? error.message : "文档管理操作失败",
        },
        known ? error.status : 500,
      );
    }
  }
  async function handle(req: IncomingMessage, res: ServerResponse, requestUrl: string) {
    try {
      const url = new URL(requestUrl, "http://localhost"),
        payload = await body(req);
      if (url.pathname === "/api/resources" && req.method === "POST") {
        const { kind, room, userId } = payload;
        if (
          !validKind(kind) ||
          typeof room !== "string" ||
          !validRoom(room) ||
          !Number.isSafeInteger(userId) ||
          Number(userId) < 1
        )
          throw new BridgeError(400, "invalid_resource", "资源参数无效");
        if (
          records.has(key(kind, room)) ||
          existsSync(resolve(dataDir, `${kind === "doc" ? "doc." : ""}${room}.bin`))
        )
          throw new BridgeError(409, "resource_exists", "资源已存在，不能重新认领所有权");
        const ownerKey = randomBytes(32).toString("base64url");
        records.set(key(kind, room), {
          kind,
          room,
          ownerId: Number(userId),
          ownerHash: hash(ownerKey),
          createdAt: new Date().toISOString(),
        });
        try {
          save();
        } catch (error) {
          records.delete(key(kind, room));
          throw error;
        }
        return json(res, { ...status(kind, room, ownerKey), ownerKey }, 201);
      }
      if (url.pathname === "/api/resources/status" && req.method === "POST") {
        if (!Array.isArray(payload.resources) || payload.resources.length > 500)
          throw new BridgeError(400, "invalid_resources", "资源列表无效");
        return json(res, {
          resources: payload.resources.map(
            (item: { kind?: unknown; room?: unknown; ownerKey?: unknown }) => {
              if (
                !item ||
                !validKind(item.kind) ||
                typeof item.room !== "string" ||
                !validRoom(item.room)
              )
                throw new BridgeError(400, "invalid_resource", "资源参数无效");
              return status(item.kind, item.room, item.ownerKey);
            },
          ),
        });
      }
      const match = url.pathname.match(
        /^\/api\/resources\/(doc|sheet)\/([\w-]{1,64})\/(trash|restore)$/,
      );
      if (!match || req.method !== "POST") throw new BridgeError(404, "not_found", "接口不存在");
      const [, kind, room, action] = match as [string, Kind, string, string];
      const record = records.get(key(kind, room));
      if (!record || !owns(record, req.headers["x-owner-key"]))
        throw new BridgeError(403, "owner_required", "只有资源所有者可以执行此操作");
      const previous = { ...record };
      if (action === "trash") record.deletedAt ??= new Date().toISOString();
      else delete record.deletedAt;
      try {
        save();
      } catch (error) {
        records.set(key(kind, room), previous);
        throw error;
      }
      if (action === "trash") onTrash(kind, room);
      return json(res, status(kind, room, req.headers["x-owner-key"]));
    } catch (error) {
      const known = error instanceof BridgeError;
      return json(
        res,
        {
          error: known ? error.code : "resource_error",
          message: known ? error.message : "资源操作失败",
        },
        known ? error.status : 500,
      );
    }
  }
  return { handle, handleDrive, assertAccessible, resolveId, contentId, managementKey };
}
