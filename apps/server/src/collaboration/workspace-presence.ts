import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, WebSocket } from "ws";
import type { RemoteCollaborator } from "@zseven-w/sheet-sdk/collab";
import { validRoom } from "../workspace/identity";

export function createWorkspacePresence() {
  const peers = new Map<string, Map<WebSocket, RemoteCollaborator>>();
  function send(roomId: string, message: unknown) {
    const data = JSON.stringify(message);
    for (const client of peers.get(roomId)?.keys() || [])
      if (client.readyState === WebSocket.OPEN) client.send(data);
  }
  function presence(id: string) {
    send(id, { type: "presence", collaborators: [...(peers.get(id)?.values() || [])] });
  }
  const wsServer = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  const servers = new Set<Server>();
  function upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const url = new URL(req.url || "/", "http://localhost");
    if (!/^\/api\/sheets\/\d+\/ws$/.test(url.pathname)) return;
    const roomId = url.searchParams.get("room") || "";
    if (!validRoom(roomId)) {
      socket.destroy();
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
      peers.get(roomId)!.set(ws, peer);
      presence(roomId);
      ws.on("message", (raw) => {
        try {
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
    return [...(peers.get(roomId)?.values() || [])];
  }

  function close() {
    for (const server of servers) server.off("upgrade", upgrade);
    servers.clear();
    for (const clients of peers.values()) for (const client of clients.keys()) client.terminate();
    peers.clear();
    wsServer.close();
  }

  return { send, install, collaborators, close };
}
