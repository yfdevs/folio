import { expect, test } from "vite-plus/test";
import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { WebSocket } from "ws";
import { createClient, startServer } from "../packages/sdk/src/index";

test("embedded service reads and writes records, closes sockets, and reloads data after restart", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-service-"));
  const dataDir = join(root, "nested", "data");
  let service = await startServer({ dataDir, port: 0, serveEditor: false });
  let socket: WebSocket | undefined;
  try {
    expect(service.host).toBe("0.0.0.0");
    expect(service.port).toBeGreaterThan(0);
    expect(service.baseUrl).toBe(`http://127.0.0.1:${service.port}`);
    expect(service.dataDir).toBe(resolve(dataDir));
    for (const networkUrl of service.lanUrls)
      expect(await (await fetch(`${networkUrl}/health`)).text()).toBe("ok");
    expect(await (await fetch(`${service.baseUrl}/health`)).text()).toBe("ok");
    const file = await service.drive.create({ kind: "sheet", name: "订单" });
    const client = service.createClient(file.id, { userId: 7, name: "宿主程序" });
    const { worksheet } = await client.createWorksheet("订单");
    const headers = await client.writeValues(worksheet.id, "A1", [["编号", "金额"]]);
    expect(headers.conflicts).toEqual([]);
    const appended = await client.appendRecords(worksheet.id, [{ 编号: "SO-001", 金额: 125 }]);
    expect(appended.conflicts).toEqual([]);
    const before = await client.listRecords(worksheet.id);
    expect(before.records[0].values).toEqual({ 编号: "SO-001", 金额: "125" });
    for (const baseUrl of service.lanUrls)
      expect(
        (await createClient({ baseUrl, documentId: file.id }).listRecords(worksheet.id)).records,
      ).toEqual(before.records);
    socket = new WebSocket(
      `${(service.lanUrls[0] ?? service.baseUrl).replace("http", "ws")}/sync?room=${file.id}`,
    );
    await once(socket, "open");
    const disconnected = once(socket, "close");
    const closing = service.stop();
    expect(service.stop()).toBe(closing);
    await closing;
    await disconnected;
    expect((await readdir(dataDir)).some((name) => name.endsWith(".bin"))).toBe(true);
    service = await startServer({ dataDir, port: service.port, serveEditor: false });
    expect((await service.createClient(file.id).listRecords(worksheet.id)).records).toEqual(
      before.records,
    );
  } finally {
    socket?.terminate();
    await service.stop();
    await rm(root, { recursive: true, force: true });
  }
});

test("custom editor assets are served with the API and headless mode serves no editor", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-service-web-"));
  const editorDir = join(root, "editor");
  await mkdir(editorDir);
  await writeFile(
    join(editorDir, "index.html"),
    '<title>Custom editor</title><link href="/favicon.png">',
  );
  await writeFile(join(editorDir, "font.woff2"), "font bytes");
  const service = await startServer({ dataDir: join(root, "data"), port: 0, editorDir });
  try {
    const response = await fetch(`${service.baseUrl}/?tool=doc`);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(await response.text()).toContain('href="/favicon-doc.png"');
    const font = await fetch(`${service.baseUrl}/font.woff2`);
    expect(font.headers.get("content-type")).toBe("font/woff2");
    expect(await font.text()).toBe("font bytes");
    const file = await service.drive.create({ kind: "sheet", name: "新表格" });
    expect((await service.createClient(file.id).getWorkbook()).title).toBe("新表格");
  } finally {
    await service.stop();
    await rm(root, { recursive: true, force: true });
  }
  const headlessRoot = await mkdtemp(join(tmpdir(), "collab-service-headless-"));
  const headless = await startServer({
    dataDir: headlessRoot,
    host: "127.0.0.1",
    port: 0,
    serveEditor: false,
  });
  try {
    expect(headless.host).toBe("127.0.0.1");
    expect(headless.lanUrls).toEqual([]);
    expect((await fetch(headless.baseUrl)).status).toBe(404);
    expect((await fetch(`${headless.baseUrl}/health`)).status).toBe(200);
  } finally {
    await headless.stop();
    await rm(headlessRoot, { recursive: true, force: true });
  }
});

test("invalid configuration fails before creating data and an occupied port rejects without retrying", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-service-invalid-"));
  const dataDir = join(root, "not-created");
  for (const port of [-1, 65536, 1.5, NaN])
    await expect(startServer({ dataDir, port, serveEditor: false })).rejects.toThrow("port");
  await expect(startServer({ dataDir: "", serveEditor: false })).rejects.toThrow("dataDir");
  await expect(startServer({ dataDir, host: "", serveEditor: false })).rejects.toThrow("host");
  await expect(startServer({ dataDir, editorDir: join(root, "missing") })).rejects.toThrow(
    "Editor assets missing",
  );
  expect(await readdir(root)).toEqual([]);
  const first = await startServer({ dataDir: join(root, "first"), port: 0, serveEditor: false });
  try {
    await expect(
      startServer({ dataDir, port: first.port, serveEditor: false }),
    ).rejects.toMatchObject({
      code: "EADDRINUSE",
    });
    expect(await (await fetch(`${first.baseUrl}/health`)).text()).toBe("ok");
    expect(await readdir(dataDir)).toEqual([]);
  } finally {
    await first.stop();
  }
  const replacement = await startServer({ dataDir, port: first.port, serveEditor: false });
  await replacement.stop();
  await rm(root, { recursive: true, force: true });
});

test("separate instances keep same-named rooms isolated and do not store data inside editor assets", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-service-isolation-"));
  const first = await startServer({ dataDir: join(root, "first"), port: 0, serveEditor: false });
  const second = await startServer({ dataDir: join(root, "second"), port: 0, serveEditor: false });
  try {
    const file = await first.drive.create({ kind: "sheet", name: "相同名称" });
    const otherFile = await second.drive.create({ kind: "sheet", name: "相同名称" });
    const client = first.createClient(file.id);
    const workbook = await client.getWorkbook();
    await client.writeValues(workbook.sheets[0].id, "A1", [["only in first"]]);
    const other = await second.createClient(otherFile.id).getWorkbook();
    expect(other.sheets[0].cells).toEqual([]);
    expect((await client.readValues(workbook.sheets[0].id, "A1")).values).toEqual([
      ["only in first"],
    ]);
    expect((await readdir(join(root, "first"))).some((name) => name.endsWith(".bin"))).toBe(true);
  } finally {
    await Promise.all([first.stop(), second.stop()]);
    await rm(root, { recursive: true, force: true });
  }
});
