import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import * as Y from "yjs";
import type { Room, RoomStore } from "./rooms";

export function installSyncUpgrade(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });
  server.on("upgrade", (req, socket, head) => {
    if (new URL(req.url || "/", "http://localhost").pathname === "/sync")
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });
  return wss;
}

function broadcastPresence(room: Room) {
  const message = JSON.stringify({
    type: "presence",
    users: [...room.clients.values()].filter(Boolean),
  });
  for (const client of room.clients.keys())
    if (client.readyState === WebSocket.OPEN) client.send(message);
}

export function installSyncConnections(
  wss: WebSocketServer,
  { rooms, getRoom }: RoomStore,
  assertAccessible: (room: string) => void = () => {},
  resolveId: (id: string) => string = (id) => id,
) {
  wss.on("connection", (ws, req) => {
    const id = resolveId(new URL(req.url!, "http://localhost").searchParams.get("room") || "");
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || (rooms.size >= 100 && !rooms.has(id))) {
      ws.close(1008, "Invalid room or server full");
      return;
    }
    try {
      assertAccessible(id);
    } catch {
      ws.close(4004, "resource_deleted");
      return;
    }
    const room = getRoom(id);
    room.clients.set(ws, null);
    ws.send(Y.encodeStateAsUpdate(room.doc));
    ws.on("message", (data, binary) => {
      try {
        assertAccessible(id);
        if (binary) {
          Y.applyUpdate(room.doc, new Uint8Array(data as Buffer), ws);
          ws.send(JSON.stringify({ type: "saved" }));
        } else {
          const bytes = Buffer.isBuffer(data)
            ? data
            : Array.isArray(data)
              ? Buffer.concat(data)
              : Buffer.from(data);
          const p = JSON.parse(bytes.toString("utf8"));
          if (p.type === "presence") {
            room.clients.set(ws, {
              id: String(p.id).slice(0, 80),
              name: String(p.name).slice(0, 30),
              cell: String(p.cell).slice(0, 20),
              sheet: String(p.sheet).slice(0, 80),
              color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#16735b",
            });
            broadcastPresence(room);
          }
        }
      } catch {
        ws.close(1008, "Invalid update");
      }
    });
    ws.on("close", () => {
      room.clients.delete(ws);
      broadcastPresence(room);
      if (!room.clients.size) {
        room.doc.destroy();
        rooms.delete(id);
      }
    });
    ws.on("error", () => ws.close());
  });
}
