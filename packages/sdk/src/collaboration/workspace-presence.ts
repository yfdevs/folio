import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, WebSocket } from "ws";
import type { RemoteCollaborator } from "@zseven-w/sheet-sdk/collab";
import { validRoom } from "../workspace/identity";

interface PeerConnection {
  peer: RemoteCollaborator;
  activity: number;
}

export function createWorkspacePresence(
  assertAccessible: (room: string) => void = () => {},
  resolveId: (id: string) => string = (id) => id,
) {
  const peers = new Map<string, Map<WebSocket, PeerConnection>>();
  let activity = 0;
  function send(roomId: string, message: unknown) {
    const data = JSON.stringify(message);
    for (const client of peers.get(roomId)?.keys() || [])
      if (client.readyState === WebSocket.OPEN) client.send(data);
  }
  function presence(id: string) {
    send(id, { type: "presence", collaborators: collaborators(id) });
  }
  const wsServer = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const servers = new Set<Server>();
  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const url = new URL(req.url || "/", "http://localhost");
    if (!/^\/api\/sheets\/\d+\/ws$/.test(url.pathname)) return;
    const roomId = resolveId(url.searchParams.get("room") || "");
    if (!validRoom(roomId)) {
      socket.destroy();
      return;
    }
    try {
      assertAccessible(roomId);
    } catch {
      wsServer.handleUpgrade(req, socket, head, (ws) => ws.close(4004, "resource_deleted"));
      return;
    }
    wsServer.handleUpgrade(req, socket, head, (ws) => {
      const peer: RemoteCollaborator = {
        userId: Number(url.searchParams.get("userId")) || 1,
        name: (url.searchParams.get("name") || "访客").slice(0, 30),
        worksheetId: 0,
        row: 0,
        col: 0,
      };
      if (!peers.has(roomId)) peers.set(roomId, new Map());
      const connection = { peer, activity: ++activity };
      peers.get(roomId)!.set(ws, connection);
      presence(roomId);
      ws.on("message", (raw) => {
        try {
          assertAccessible(roomId);
          const bytes = Buffer.isBuffer(raw)
            ? raw
            : Array.isArray(raw)
              ? Buffer.concat(raw)
              : Buffer.from(raw);
          const message = JSON.parse(bytes.toString("utf8"));
          if (message.type === "cursor") {
            const fields = ["worksheetId", "row", "col", "anchorRow", "anchorCol"] as const;
            for (const key of fields)
              if (Number.isSafeInteger(message[key]) && message[key] >= 0) peer[key] = message[key];
            peer.editing = !!message.editing;
            connection.activity = ++activity;
            presence(roomId);
          }
        } catch {
          ws.close(1008, "Invalid cursor");
        }
      });
      ws.on("close", () => {
        peers.get(roomId)?.delete(ws);
        presence(roomId);
        if (!peers.get(roomId)?.size) peers.delete(roomId);
      });
      ws.on("error", () => ws.close());
    });
  }
  function install(server: Server) {
    servers.add(server);
    server.on("upgrade", upgrade);
  }
  function collaborators(roomId: string) {
    const users = new Map<number, PeerConnection>();
    for (const connection of peers.get(roomId)?.values() || []) {
      const previous = users.get(connection.peer.userId);
      if (!previous || connection.activity > previous.activity)
        users.set(connection.peer.userId, connection);
    }
    // One avatar/cursor per user; sockets remain independent for broadcasts and cleanup.
    return [...users.values()].map(({ peer }) => peer);
  }

  function close() {
    for (const server of servers) server.off("upgrade", upgrade);
    servers.clear();
    for (const clients of peers.values()) for (const client of clients.keys()) client.terminate();
    peers.clear();
    wsServer.close();
  }

  const disconnect = (id: string) => {
    for (const client of peers.get(id)?.keys() ?? []) client.close(4004, "resource_deleted");
  };
  return { send, install, collaborators, close, disconnect };
}
