import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { WebSocket } from "ws";
import * as Y from "yjs";

export type Room = { doc: Y.Doc; clients: Map<WebSocket, unknown>; path: string };

export function createRoomStore(dataDir: string) {
  mkdirSync(dataDir, { recursive: true });
  const rooms = new Map<string, Room>();
  function getRoom(id: string): Room {
    const existing = rooms.get(id);
    if (existing) return existing;
    const doc = new Y.Doc(),
      path = resolve(dataDir, `${id}.bin`);
    if (existsSync(path)) Y.applyUpdate(doc, readFileSync(path));
    const room: Room = { doc, clients: new Map(), path };
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      // Persist before broadcasting: a reported synced update has reached disk.
      writeFileSync(`${path}.tmp`, Y.encodeStateAsUpdate(doc));
      renameSync(`${path}.tmp`, path);
      for (const client of room.clients.keys())
        if (client !== origin && client.readyState === WebSocket.OPEN) client.send(update);
    });
    rooms.set(id, room);
    return room;
  }
  function close() {
    for (const room of rooms.values()) {
      for (const client of room.clients.keys()) client.terminate();
      room.doc.destroy();
    }
    rooms.clear();
  }
  return { rooms, getRoom, close };
}

export type RoomStore = ReturnType<typeof createRoomStore>;
