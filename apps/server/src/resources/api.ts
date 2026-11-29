import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { body, BridgeError, json } from "../http/workspace";
import { validRoom } from "../workspace/identity";

type Kind = "doc" | "sheet";
interface ResourceRecord {
  kind: Kind;
  room: string;
  ownerId: number;
  ownerHash: string;
  createdAt: string;
  deletedAt?: string;
}
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const validKind = (kind: unknown): kind is Kind => kind === "doc" || kind === "sheet";

/** Management capabilities stay in this private index, never in a shared Y.Doc or URL. */
export function createResourceApi(dataDir: string, onTrash: (kind: Kind, room: string) => void) {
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
      managed: !!record,
      canManage: owns(record, secret),
      deletedAt: record?.deletedAt,
    };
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
      if (!record || !owns(record, req.headers["x-folio-owner-key"]))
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
      return json(res, status(kind, room, req.headers["x-folio-owner-key"]));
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
  return { handle, assertAccessible };
}
