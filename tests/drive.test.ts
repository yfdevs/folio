import { expect, test } from "vite-plus/test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { WebSocket } from "ws";
import { startServer, createClient, createDriveClient } from "../packages/sdk/src/index";

async function fixture() {
  const dataDir = await mkdtemp(join(tmpdir(), "shared-drive-"));
  const server = await startServer({ dataDir, port: 0, serveEditor: false });
  const ownerKeys: Record<string, string> = {};
  const alice = createDriveClient({ baseUrl: server.baseUrl, userId: 12, name: "小林", ownerKeys });
  const bob = createDriveClient({ baseUrl: server.baseUrl, userId: 13, name: "小陈" });
  return {
    server,
    dataDir,
    alice,
    bob,
    ownerKeys,
    close: async () => {
      await server.stop();
      await rm(dataDir, { recursive: true, force: true });
    },
  };
}

test("shared directory discovers documents across clients, hides capabilities and follows live titles", async () => {
  const f = await fixture();
  try {
    const folder = await f.alice.create({ kind: "folder", name: "项目" });
    const doc = await f.alice.create({ kind: "doc", name: "方案", parentId: folder.id });
    const sheet = await f.alice.create({ kind: "sheet", name: "预算", parentId: folder.id });
    expect(sheet.id).toMatch(/^[a-f0-9]{32}$/);
    expect((await f.bob.list()).items.map((item) => item.name)).toEqual(["项目"]);
    const listed = await f.bob.list({ recursive: true });
    expect(listed.total).toBe(3);
    expect(JSON.stringify(listed)).not.toMatch(/ownerKey|ownerHash|managementKey|"room"/);
    expect(listed.items.every((item) => !item.canManage)).toBe(true);
    expect((await f.alice.get(sheet.id)).canManage).toBe(true);
    const workbook = await f.alice.openWorkbook(sheet.id);
    await workbook.renameWorkbook("预算修订");
    expect((await f.bob.get(sheet.id)).name).toBe("预算修订");
    expect((await fetch(`${f.server.baseUrl}/api/documents/${doc.id}`)).status).toBe(200);
    await expect(f.alice.openWorkbook(doc.id)).rejects.toThrow("电子表格");
    expect(
      (await f.bob.list({ recursive: true, query: "修订", kind: "sheet" })).items.map(
        (item) => item.id,
      ),
    ).toEqual([sheet.id]);
  } finally {
    await f.close();
  }
});

test("folder moves validate cycles, ownership and revisions; subtree trash restores original structure", async () => {
  const f = await fixture();
  try {
    const parent = await f.alice.create({ kind: "folder", name: "父目录" });
    const child = await f.alice.create({ kind: "folder", name: "子目录", parentId: parent.id });
    const sheet = await f.alice.create({ kind: "sheet", name: "数据", parentId: child.id });
    await expect(f.alice.move(parent.id, child.id)).rejects.toMatchObject({ status: 400 });
    await expect(f.bob.move(sheet.id, null)).rejects.toMatchObject({ status: 403 });
    const moved = await f.alice.move(sheet.id, parent.id, sheet.revision);
    await expect(f.alice.rename(sheet.id, "过时修改", sheet.revision)).rejects.toMatchObject({
      status: 409,
    });
    expect(moved.parentId).toBe(parent.id);
    await f.alice.trash(parent.id);
    expect((await f.bob.list({ recursive: true })).total).toBe(0);
    expect((await f.bob.list({ recursive: true, view: "trash" })).total).toBe(0);
    expect((await f.alice.list({ recursive: true, view: "trash" })).total).toBe(3);
    await expect(f.alice.restore(sheet.id)).rejects.toMatchObject({ status: 409 });
    await expect(f.alice.get(sheet.id)).rejects.toMatchObject({ status: 410 });
    await f.alice.restore(parent.id);
    expect((await f.alice.get(child.id)).parentId).toBe(parent.id);
    expect((await f.alice.get(sheet.id)).parentId).toBe(parent.id);
    expect((await f.alice.list({ recursive: true })).total).toBe(3);
    const foreign = await f.bob.create({ kind: "doc", name: "他人文档", parentId: child.id });
    await expect(f.alice.trash(parent.id)).rejects.toMatchObject({ status: 403 });
    expect((await f.alice.get(parent.id)).deletedAt).toBeUndefined();
    await f.server.drive.trash(parent.id);
    await f.server.drive.restore(parent.id);
    expect((await f.bob.get(foreign.id)).deletedAt).toBeUndefined();
  } finally {
    await f.close();
  }
});

test("favorites, recent visits, folders and workbook data persist across service restart", async () => {
  const f = await fixture();
  let restarted: Awaited<ReturnType<typeof startServer>> | undefined;
  try {
    const file = await f.alice.create({ kind: "sheet", name: "持久化" });
    await f.alice.setStarred(file.id, true);
    await f.alice.recordVisit(file.id);
    expect((await f.bob.list({ view: "starred", recursive: true })).total).toBe(0);
    expect((await f.bob.list({ view: "recent", recursive: true })).total).toBe(0);
    const client = f.server.createClient(file.id);
    const book = await client.getWorkbook();
    await client.writeValues(book.sheets[0].id, "A1", [["编号"], ["A01"]]);
    await f.server.stop();
    restarted = await startServer({ dataDir: f.dataDir, port: 0, serveEditor: false });
    const remote = createDriveClient({
      baseUrl: restarted.baseUrl,
      userId: 12,
      ownerKeys: f.ownerKeys,
    });
    expect((await remote.list({ view: "starred", recursive: true })).items[0].id).toBe(file.id);
    expect((await remote.list({ view: "recent", recursive: true })).items[0].id).toBe(file.id);
    expect(
      (await restarted.createClient(file.id).listRecords(book.sheets[0].id)).records[0].values,
    ).toEqual({ 编号: "A01" });
  } finally {
    await restarted?.stop();
    await f.close();
  }
});

test("legacy files remain discoverable without ownership adoption; unknown public IDs create no files", async () => {
  const f = await fixture();
  try {
    await createClient({ baseUrl: f.server.baseUrl, room: "old-data" }).getWorkbook();
    const entry = (await f.alice.list()).items[0];
    expect(entry.creatorName).toBe("历史文档");
    expect(entry.canManage).toBe(false);
    const resolved = await (
      await fetch(`${f.server.baseUrl}/api/drive/resolve?kind=sheet&id=old-data`)
    ).json();
    expect(resolved.item.id).toBe(entry.id);
    await expect(f.alice.trash(entry.id)).rejects.toMatchObject({ status: 403 });
    await f.server.drive.rename(entry.id, "历史数据");
    const before = await readdir(f.dataDir);
    await expect(f.server.createClient("f".repeat(32)).getWorkbook()).rejects.toMatchObject({
      status: 404,
    });
    expect(await readdir(f.dataDir)).toEqual(before);
    expect((await f.alice.get(entry.id)).name).toBe("历史数据");
  } finally {
    await f.close();
  }
});

test("trashing a shared document disconnects live clients and blocks reopening until restored", async () => {
  const f = await fixture();
  const sockets: WebSocket[] = [];
  try {
    for (const kind of ["doc", "sheet"] as const) {
      const file = await f.alice.create({ kind, name: kind });
      const path = kind === "doc" ? `/api/documents/${file.id}/ws` : `/sync?room=${file.id}`;
      const socket = new WebSocket(f.server.baseUrl.replace("http", "ws") + path);
      sockets.push(socket);
      await once(socket, "open");
      const closed = once(socket, "close");
      await f.alice.trash(file.id);
      expect((await closed)[0]).toBe(4004);
      await expect(f.alice.get(file.id)).rejects.toMatchObject({ status: 410 });
      await f.alice.restore(file.id);
      expect((await f.alice.get(file.id)).deletedAt).toBeUndefined();
    }
  } finally {
    for (const socket of sockets) socket.terminate();
    await f.close();
  }
});
