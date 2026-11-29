import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import * as Y from "yjs";
import { body, BridgeError, json } from "../http/workspace";
import type { RoomStore } from "../collaboration/rooms";

interface Version {
  id: string;
  title: string;
  name: string;
  createdAt: string;
  state: string;
}
interface Peer {
  userId: number;
  name: string;
  clientId?: number;
  awareness?: number[];
}

/** Document content is separate from sheets, even when the public room names match. */
export function createDocumentApi(
  store: RoomStore,
  assertAccessible: (room: string) => void = () => {},
  resolveId: (id: string) => string = (id) => id,
) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });
  const groups = new Map<string, Map<WebSocket, Peer>>();
  const servers = new Set<Server>();
  function open(id: string) {
    id = resolveId(id);
    assertAccessible(id);
    const room = store.getRoom(`doc.${id}`);
    if (!room.doc.getMap("document-meta").has("createdAt")) {
      room.doc.transact(() => {
        const stamp = new Date().toISOString();
        room.doc.getMap("document-meta").set("createdAt", stamp);
        room.doc.getMap("document-meta").set("updatedAt", stamp);
        room.doc.getText("document-title").insert(0, "未命名文档");
        room.doc.getXmlFragment("document-body").insert(0, [new Y.XmlElement("paragraph")]);
      });
    }
    return room;
  }
  function checkpoint(id: string, name: string) {
    const { doc } = open(id);
    const copy = new Y.Doc();
    copy.getText("document-title").insert(0, doc.getText("document-title").toJSON());
    copy.getXmlFragment("document-body").insert(
      0,
      doc
        .getXmlFragment("document-body")
        .toArray()
        .filter(
          (node): node is Y.XmlElement | Y.XmlText =>
            node instanceof Y.XmlElement || node instanceof Y.XmlText,
        )
        .map((node) => node.clone()),
    );
    const version: Version = {
      id: crypto.randomUUID(),
      name: name.slice(0, 100) || "手动保存",
      title: doc.getText("document-title").toJSON(),
      createdAt: new Date().toISOString(),
      state: Buffer.from(Y.encodeStateAsUpdate(copy)).toString("base64"),
    };
    copy.destroy();
    const history = store.getRoom(`doc-history.${id}`).doc.getArray<Version>("versions");
    history.insert(0, [version]);
    if (history.length > 30) history.delete(30, history.length - 30);
    return version;
  }
  function presence(id: string) {
    const peers = groups.get(id);
    const message = JSON.stringify({
      type: "presence",
      users: [
        ...new Map(
          [...(peers?.values() || [])].map((p) => [p.userId, { userId: p.userId, name: p.name }]),
        ).values(),
      ],
    });
    for (const ws of peers?.keys() || []) if (ws.readyState === WebSocket.OPEN) ws.send(message);
  }
  async function handle(req: IncomingMessage, res: ServerResponse, requestUrl: string) {
    const url = new URL(requestUrl, "http://localhost");
    const match = url.pathname.match(
      /^\/api\/documents\/([\w-]{1,64})(?:\/(versions)(?:\/([\w-]+)\/restore)?)?$/,
    );
    if (!match) return json(res, { error: "not_found", message: "接口不存在" }, 404);
    const [, identifier, resource, versionId] = match;
    const id = resolveId(identifier);
    try {
      const room = open(id);
      if (!resource && req.method === "GET")
        return json(res, {
          id,
          title: room.doc.getText("document-title").toJSON(),
          createdAt: room.doc.getMap("document-meta").get("createdAt"),
          updatedAt: room.doc.getMap("document-meta").get("updatedAt"),
        });
      if (resource === "versions") {
        const history = store.getRoom(`doc-history.${id}`).doc.getArray<Version>("versions");
        if (versionId && req.method === "POST") {
          const version = history.toArray().find((v) => v.id === versionId);
          if (!version) throw new BridgeError(404, "not_found", "历史版本不存在");
          checkpoint(id, "恢复前自动备份");
          const copy = new Y.Doc();
          Y.applyUpdate(copy, Buffer.from(version.state, "base64"));
          room.doc.transact(() => {
            const fragment = room.doc.getXmlFragment("document-body");
            fragment.delete(0, fragment.length);
            fragment.insert(
              0,
              copy
                .getXmlFragment("document-body")
                .toArray()
                .filter(
                  (node): node is Y.XmlElement | Y.XmlText =>
                    node instanceof Y.XmlElement || node instanceof Y.XmlText,
                )
                .map((node) => node.clone()),
            );
            const title = room.doc.getText("document-title");
            title.delete(0, title.length);
            title.insert(0, copy.getText("document-title").toJSON());
            room.doc.getMap("document-meta").set("updatedAt", new Date().toISOString());
          });
          copy.destroy();
          return json(res, { restored: true });
        }
        if (!versionId && req.method === "POST") {
          const payload = await body(req);
          const { state: _state, ...version } = checkpoint(
            id,
            typeof payload.name === "string" ? payload.name : "手动保存",
          );
          return json(res, version, 201);
        }
        if (!versionId && req.method === "GET")
          return json(res, {
            versions: history.toArray().map(({ state: _state, ...version }) => version),
          });
      }
      return json(res, { error: "method_not_allowed", message: "不支持的操作" }, 405);
    } catch (error) {
      const known = error instanceof BridgeError;
      return json(
        res,
        {
          error: known ? error.code : "document_error",
          message: known ? error.message : "文档操作失败",
        },
        known ? error.status : 500,
      );
    }
  }
  function install(server: Server) {
    servers.add(server);
    server.on("upgrade", upgrade);
  }
  const upgrade = (req: IncomingMessage, socket: import("node:stream").Duplex, head: Buffer) => {
    const url = new URL(req.url || "/", "http://localhost");
    const match = url.pathname.match(/^\/api\/documents\/([\w-]{1,64})\/ws$/);
    if (!match) return;
    const id = resolveId(match[1]);
    try {
      assertAccessible(id);
    } catch {
      sockets.handleUpgrade(req, socket, head, (ws) => ws.close(4004, "resource_deleted"));
      return;
    }
    const room = open(id);
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const peer: Peer = {
        userId: Number(url.searchParams.get("userId")) || 1,
        name: (url.searchParams.get("name") || "访客").slice(0, 30),
      };
      if (!groups.has(id)) groups.set(id, new Map());
      groups.get(id)!.set(ws, peer);
      room.clients.set(ws, peer);
      ws.send(Y.encodeStateAsUpdate(room.doc));
      presence(id);
      for (const other of groups.get(id)!.values())
        if (other.awareness)
          ws.send(JSON.stringify({ type: "awareness", update: other.awareness }));
      ws.on("message", (bytes, binary) => {
        try {
          assertAccessible(id);
          if (!binary) {
            const message = JSON.parse(
              (Buffer.isBuffer(bytes)
                ? bytes
                : Array.isArray(bytes)
                  ? Buffer.concat(bytes)
                  : Buffer.from(bytes)
              ).toString("utf8"),
            );
            if (
              message.type !== "awareness" ||
              !Number.isSafeInteger(message.clientId) ||
              !Array.isArray(message.update) ||
              message.update.length > 65536 ||
              !message.update.every(
                (byte: unknown) =>
                  Number.isInteger(byte) && Number(byte) >= 0 && Number(byte) <= 255,
              )
            )
              return;
            peer.clientId = message.clientId;
            peer.awareness = message.update;
            const payload = JSON.stringify({ type: "awareness", update: peer.awareness });
            for (const other of groups.get(id)!.keys())
              if (other !== ws && other.readyState === WebSocket.OPEN) other.send(payload);
            return;
          }
          const update = Buffer.isBuffer(bytes)
            ? bytes
            : Array.isArray(bytes)
              ? Buffer.concat(bytes)
              : Buffer.from(bytes);
          Y.applyUpdate(room.doc, update, ws);
          room.doc.getMap("document-meta").set("updatedAt", new Date().toISOString());
          ws.send(JSON.stringify({ type: "saved" }));
        } catch {
          ws.close(1008, "Invalid document update");
        }
      });
      ws.on("close", () => {
        for (const other of groups.get(id)?.keys() || [])
          if (other !== ws && other.readyState === WebSocket.OPEN && peer.clientId !== undefined)
            other.send(JSON.stringify({ type: "remove-awareness", clients: [peer.clientId] }));
        room.clients.delete(ws);
        groups.get(id)?.delete(ws);
        presence(id);
        if (!groups.get(id)?.size) groups.delete(id);
      });
      ws.on("error", () => ws.close());
    });
  };
  function close() {
    for (const server of servers) server.off("upgrade", upgrade);
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
    groups.clear();
  }
  const disconnect = (id: string) => {
    for (const client of groups.get(id)?.keys() ?? []) client.close(4004, "resource_deleted");
  };
  function rename(id: string, title: string) {
    const room = open(id);
    room.doc.transact(() => {
      const text = room.doc.getText("document-title");
      text.delete(0, text.length);
      text.insert(0, title);
      room.doc.getMap("document-meta").set("updatedAt", new Date().toISOString());
    });
  }
  return { handle, install, close, disconnect, rename };
}
