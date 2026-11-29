import { expect, test, vi } from "vite-plus/test";
import { IDBFactory } from "fake-indexeddb";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import * as Y from "yjs";
import { createWorkspaceServer } from "../apps/server/src/server";
import { DocSession, replaceYText } from "../packages/ui/src/pages/doc/doc-session";
import { DocCache } from "../packages/ui/src/pages/doc/doc-cache";

const blankBrowser = (origin: string) => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("location", new URL(origin));
  vi.stubGlobal("WebSocket", WebSocket);
  vi.stubGlobal("indexedDB", new IDBFactory());
};

test("real document clients save, relay carets, reload offline drafts and merge after reconnection", async () => {
  const dir = await mkdtemp(join(tmpdir(), "folio-doc-client-"));
  let app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: dir });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const port = (app.server.address() as AddressInfo).port;
  blankBrowser(`http://127.0.0.1:${port}`);
  const sessions: DocSession[] = [];
  try {
    const a = new DocSession("client-check", 1, "甲");
    sessions.push(a);
    const b = new DocSession("client-check", 2, "乙");
    sessions.push(b);
    await expect.poll(() => a.state.ready && b.state.ready).toBe(true);
    await expect.poll(() => a.state.status).toBe("saved");
    replaceYText(a.doc.getText("document-title"), "共享标题");
    await expect.poll(() => b.doc.getText("document-title").toJSON()).toBe("共享标题");
    await expect.poll(() => a.state.status).toBe("saved");
    a.awareness.setLocalStateField("user", { name: "甲", color: "#1677ff" });
    await expect.poll(() => b.awareness.getStates().get(a.doc.clientID)?.user?.name).toBe("甲");
    await app.close();
    await expect.poll(() => a.state.status).toBe("offline");
    replaceYText(a.doc.getText("document-title"), "离线草稿");
    await a.destroy();
    sessions.splice(sessions.indexOf(a), 1);
    const reopened = new DocSession("client-check", 1, "甲");
    sessions.push(reopened);
    await expect.poll(() => reopened.state.ready).toBe(true);
    expect(reopened.doc.getText("document-title").toJSON()).toBe("离线草稿");
    app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: dir });
    app.server.listen(port, "127.0.0.1");
    await once(app.server, "listening");
    await expect.poll(() => reopened.state.status, { timeout: 4000 }).toBe("saved");
    await expect.poll(() => b.doc.getText("document-title").toJSON()).toBe("离线草稿");
    reopened.rename("甲的新名称");
    await expect
      .poll(() => b.state.users.find((peer) => peer.userId === 1)?.name, { timeout: 4000 })
      .toBe("甲的新名称");
    expect(reopened.doc.getText("document-title").toJSON()).toBe("离线草稿");
  } finally {
    await Promise.all(sessions.map((session) => session.destroy()));
    await app.close();
    await rm(dir, { recursive: true, force: true });
    vi.unstubAllGlobals();
  }
});

test("offline document snapshots are scoped by identity and gracefully handle unavailable IndexedDB", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  const a = new Y.Doc(),
    b = new Y.Doc(),
    restored = new Y.Doc();
  const failed = vi.fn();
  const cache = new DocCache(a, "user-a:room", failed);
  const isolated = new DocCache(b, "user-b:room", failed);
  const reloaded = new DocCache(restored, "user-a:room", failed);
  try {
    await cache.load();
    a.getText("document-title").insert(0, "私有缓存");
    await cache.flush();
    await isolated.load();
    expect(b.getText("document-title").length).toBe(0);
    await reloaded.load();
    expect(restored.getText("document-title").toJSON()).toBe("私有缓存");
    expect(failed).not.toHaveBeenCalled();
    vi.stubGlobal("indexedDB", undefined);
    const unavailable = new DocCache(new Y.Doc(), "unavailable", failed);
    await unavailable.load();
    expect(failed).toHaveBeenCalledOnce();
    await unavailable.destroy();
  } finally {
    await Promise.all([cache.destroy(), isolated.destroy(), reloaded.destroy()]);
    a.destroy();
    b.destroy();
    restored.destroy();
    vi.unstubAllGlobals();
  }
});

test("cache eviction retains unsynchronized drafts even when the normal snapshot limit is exceeded", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  const draft = new Y.Doc();
  const pinned = new DocCache(draft, "user:pending", () => {});
  try {
    await pinned.load();
    draft.getText("document-title").insert(0, "不能丢失的离线修改");
    pinned.setPending(true);
    await pinned.flush();
    for (let index = 0; index < 23; index++) {
      const doc = new Y.Doc();
      const cache = new DocCache(doc, `user:saved-${index}`, () => {});
      await cache.load();
      doc.getText("document-title").insert(0, "已同步内容");
      cache.setPending(false);
      await cache.destroy();
      doc.destroy();
    }
    const recovered = new Y.Doc();
    const cache = new DocCache(recovered, "user:pending", () => {});
    await cache.load();
    expect(recovered.getText("document-title").toJSON()).toBe("不能丢失的离线修改");
    await cache.destroy();
    recovered.destroy();
  } finally {
    await pinned.destroy();
    draft.destroy();
    vi.unstubAllGlobals();
  }
});

test("deleted documents stop live and cached clients instead of falling back to editable offline mode", async () => {
  const dir = await mkdtemp(join(tmpdir(), "folio-deleted-client-"));
  const app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: dir });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  const origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  blankBrowser(origin);
  const sessions: DocSession[] = [];
  try {
    const created = await fetch(origin + "/api/resources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "doc", room: "deleted-cache-check", userId: 1 }),
    });
    const { ownerKey } = await created.json();
    const live = new DocSession("deleted-cache-check", 1, "所有者");
    sessions.push(live);
    await expect.poll(() => live.state.ready).toBe(true);
    replaceYText(live.doc.getText("document-title"), "恢复时保留标题");
    await expect.poll(() => live.state.status).toBe("saved");
    const removed = await fetch(origin + "/api/resources/doc/deleted-cache-check/trash", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Folio-Owner-Key": ownerKey },
      body: "{}",
    });
    expect(removed.status).toBe(200);
    await expect.poll(() => live.state.deleted).toBe(true);
    const cached = new DocSession("deleted-cache-check", 1, "所有者");
    sessions.push(cached);
    await expect.poll(() => cached.state.deleted).toBe(true);
    expect(cached.state.status).toBe("error");
    expect(
      (
        await fetch(origin + "/api/resources/doc/deleted-cache-check/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Folio-Owner-Key": ownerKey },
          body: "{}",
        })
      ).status,
    ).toBe(200);
    const restored = new DocSession("deleted-cache-check", 1, "所有者");
    sessions.push(restored);
    await expect.poll(() => restored.state.status).toBe("saved");
    expect(restored.doc.getText("document-title").toJSON()).toBe("恢复时保留标题");
  } finally {
    await Promise.all(sessions.map((session) => session.destroy()));
    await app.close();
    await rm(dir, { recursive: true, force: true });
    vi.unstubAllGlobals();
  }
});
