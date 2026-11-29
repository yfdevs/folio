import { expect, test } from "vite-plus/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import * as Y from "yjs";
import { createWorkspaceServer } from "../packages/sdk/src/server";
import { replaceYText } from "../packages/ui/src/pages/doc/doc-session";

async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), "collab-doc-"));
  let app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: dir });
  const sockets: WebSocket[] = [];
  const docs: Y.Doc[] = [];
  let origin = "";
  async function start() {
    app.server.listen(0, "127.0.0.1");
    await once(app.server, "listening");
    origin = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  }
  await start();
  const connect = async (room: string, userId = 10, name = "测试用户") => {
    const doc = new Y.Doc();
    docs.push(doc);
    const socket = new WebSocket(
      origin.replace("http", "ws") +
        `/api/documents/${room}/ws?userId=${userId}&name=${encodeURIComponent(name)}`,
    );
    sockets.push(socket);
    let saved = 0;
    let users: { userId: number; name: string }[] = [];
    const messages: Record<string, unknown>[] = [];
    socket.on("message", (data, binary) => {
      const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      if (binary) Y.applyUpdate(doc, bytes, "remote");
      else {
        const message = JSON.parse(bytes.toString());
        messages.push(message);
        if (message.type === "saved") saved++;
        if (message.type === "presence") users = message.users;
      }
    });
    await once(socket, "open");
    await expect.poll(() => doc.getXmlFragment("document-body").length).toBeGreaterThan(0);
    return {
      doc,
      socket,
      messages,
      users: () => users,
      write: async (run: () => void) => {
        const before = saved;
        const vector = Y.encodeStateVector(doc);
        run();
        socket.send(Y.encodeStateAsUpdate(doc, vector));
        await expect.poll(() => saved).toBe(before + 1);
      },
    };
  };
  const api = async (path: string, method = "GET", data?: unknown) => {
    const response = await fetch(origin + path, {
      method,
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
    return { status: response.status, data: await response.json() };
  };
  return {
    connect,
    api,
    store: () => app.roomStore,
    restart: async () => {
      for (const socket of sockets) socket.terminate();
      await app.close();
      app = createWorkspaceServer({ projectRoot: process.cwd(), dataDir: dir });
      await start();
    },
    close: async () => {
      for (const socket of sockets) socket.terminate();
      await app.close();
      for (const doc of docs) doc.destroy();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

function replaceBody(doc: Y.Doc, text: string) {
  doc.transact(() => {
    const fragment = doc.getXmlFragment("document-body");
    fragment.delete(0, fragment.length);
    const paragraph = new Y.XmlElement("heading");
    paragraph.setAttribute("level", "2");
    const value = new Y.XmlText();
    value.insert(0, text, { bold: {} });
    paragraph.insert(0, [value]);
    fragment.insert(0, [paragraph]);
  });
}

test("documents synchronize rich body, title and comments, persist across restart and remain isolated from sheets", async () => {
  const f = await fixture();
  try {
    const a = await f.connect("shared", 10, "甲");
    const b = await f.connect("shared", 20, "乙");
    const other = await f.connect("different");
    await a.write(() => {
      replaceBody(a.doc, "云文档正文");
      replaceYText(a.doc.getText("document-title"), "协作文档");
      a.doc.getMap("document-comments").set("c1", { body: "评审意见" });
    });
    await expect.poll(() => b.doc.getXmlFragment("document-body").toJSON()).toContain("云文档正文");
    expect(
      (b.doc.getXmlFragment("document-body").get(0) as Y.XmlElement).getAttribute("level"),
    ).toBe("2");
    expect(b.doc.getText("document-title").toJSON()).toBe("协作文档");
    expect(b.doc.getMap("document-comments").get("c1")).toEqual({ body: "评审意见" });
    expect(other.doc.getXmlFragment("document-body").toJSON()).not.toContain("云文档正文");
    expect(f.store().getRoom("shared").doc.getXmlFragment("document-body").length).toBe(0);
    await f.restart();
    const restored = await f.connect("shared");
    expect(restored.doc.getXmlFragment("document-body").toJSON()).toContain("云文档正文");
    expect(restored.doc.getText("document-title").toJSON()).toBe("协作文档");
    expect((await f.api("/api/documents/shared")).data.title).toBe("协作文档");
  } finally {
    await f.close();
  }
});

test("concurrent disconnected edits merge on reconnection without replacing the other writer", async () => {
  const f = await fixture();
  try {
    const a = await f.connect("merge");
    await a.write(() => replaceBody(a.doc, "原文"));
    const offline = new Y.Doc();
    Y.applyUpdate(offline, Y.encodeStateAsUpdate(a.doc));
    const base = Y.encodeStateVector(offline);
    const offlineText = (offline.getXmlFragment("document-body").get(0) as Y.XmlElement).get(
      0,
    ) as Y.XmlText;
    offlineText.insert(0, "离线");
    await a.write(() => {
      const text = (a.doc.getXmlFragment("document-body").get(0) as Y.XmlElement).get(
        0,
      ) as Y.XmlText;
      text.insert(text.length, "在线");
    });
    const observer = await f.connect("merge", 20);
    a.socket.send(Y.encodeStateAsUpdate(offline, base));
    await expect
      .poll(() =>
        ((observer.doc.getXmlFragment("document-body").get(0) as Y.XmlElement).get(0) as Y.XmlText)
          .toDelta()
          .map((delta: { insert?: string }) => delta.insert || "")
          .join(""),
      )
      .toContain("离线原文在线");
    offline.destroy();
  } finally {
    await f.close();
  }
});

test("version restore preserves rich content, broadcasts to connected editors and backs up the overwritten state", async () => {
  const f = await fixture();
  try {
    const a = await f.connect("history");
    await a.write(() => {
      replaceBody(a.doc, "第一版");
      replaceYText(a.doc.getText("document-title"), "初稿");
    });
    const version = await f.api("/api/documents/history/versions", "POST", { name: "评审版" });
    expect(version.status).toBe(201);
    expect(version.data).not.toHaveProperty("state");
    await a.write(() => {
      replaceBody(a.doc, "第二版");
      replaceYText(a.doc.getText("document-title"), "修改后");
    });
    expect(
      (await f.api(`/api/documents/history/versions/${version.data.id}/restore`, "POST", {}))
        .status,
    ).toBe(200);
    await expect.poll(() => a.doc.getXmlFragment("document-body").toJSON()).toContain("第一版");
    expect(a.doc.getText("document-title").toJSON()).toBe("初稿");
    const list = (await f.api("/api/documents/history/versions")).data.versions;
    expect(list[0].name).toBe("恢复前自动备份");
    expect(list[0].title).toBe("修改后");
    expect(
      (await f.api(`/api/documents/history/versions/${list[0].id}/restore`, "POST", {})).status,
    ).toBe(200);
    await expect.poll(() => a.doc.getXmlFragment("document-body").toJSON()).toContain("第二版");
    expect(
      (await f.api("/api/documents/history/versions/missing/restore", "POST", {})).status,
    ).toBe(404);
  } finally {
    await f.close();
  }
});

test("presence deduplicates browser tabs and awareness is relayed and removed on disconnect", async () => {
  const f = await fixture();
  try {
    const a = await f.connect("presence", 10);
    const b = await f.connect("presence", 10);
    await expect.poll(() => a.users().length).toBe(1);
    a.socket.send(JSON.stringify({ type: "awareness", clientId: 1234, update: [1, 2, 3] }));
    await expect.poll(() => b.messages.some((m) => m.type === "awareness")).toBe(true);
    a.socket.close();
    await expect.poll(() => b.messages.some((m) => m.type === "remove-awareness")).toBe(true);
    expect(b.users().length).toBe(1);
  } finally {
    await f.close();
  }
});

test("invalid document paths are rejected without creating content and history retention is bounded", async () => {
  const f = await fixture();
  try {
    expect((await f.api("/api/documents/invalid!")).status).toBe(404);
    expect(f.store().rooms.size).toBe(0);
    for (let n = 0; n < 32; n++)
      await f.api("/api/documents/bounded/versions", "POST", { name: `版本${n}` });
    const versions = (await f.api("/api/documents/bounded/versions")).data.versions;
    expect(versions).toHaveLength(30);
    expect(versions[0].name).toBe("版本31");
    expect((await f.api("/api/documents/bounded", "DELETE")).status).toBe(405);
  } finally {
    await f.close();
  }
});
