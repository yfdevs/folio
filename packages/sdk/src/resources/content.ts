import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import * as Y from "yjs";
import type { SheetSnapshot } from "@folio/core/sheet";
import type { RoomStore } from "../collaboration/rooms";

/** Read cold metadata without retaining every document as an active collaboration session. */
export function createContentReader(dataDir: string, store: RoomStore) {
  const cache = new Map<string, { version: string; meta: { name: string; updatedAt: string } }>();
  return (kind: "doc" | "sheet", id: string) => {
    const key = `${kind === "doc" ? "doc." : ""}${id}`,
      path = resolve(dataDir, `${key}.bin`);
    const active = store.rooms.get(key),
      stat = statSync(path),
      version = `${stat.mtimeMs}:${stat.size}`;
    if (!active && cache.get(key)?.version === version) return cache.get(key)!.meta;
    const doc = active?.doc ?? new Y.Doc();
    try {
      if (!active) Y.applyUpdate(doc, readFileSync(path));
      const snapshot = doc.getMap<SheetSnapshot>("native").get("snapshot");
      const name =
        kind === "doc"
          ? doc.getText("document-title").toJSON() || "未命名文档"
          : snapshot?.title || String(doc.getMap<string>("meta").get("title") || "未命名表格");
      const updatedAt =
        kind === "doc"
          ? String(doc.getMap<string>("document-meta").get("updatedAt") || stat.mtime.toISOString())
          : snapshot?.updatedAt || stat.mtime.toISOString();
      const meta = { name, updatedAt };
      cache.set(key, { version, meta });
      return meta;
    } finally {
      if (!active) doc.destroy();
    }
  };
}
