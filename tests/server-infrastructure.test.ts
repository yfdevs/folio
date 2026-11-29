import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Y from "yjs";
import { createRoomStore, type RoomStore } from "../packages/sdk/src/collaboration/rooms";
import { serveStatic } from "../packages/sdk/src/http/static";

test("room stores isolate rooms and reload persisted updates in a fresh store", async () => {
  const root = await mkdtemp(join(tmpdir(), "collab-rooms-"));
  const stores: RoomStore[] = [];
  try {
    const dataDir = join(root, "nested", "data");
    const store = createRoomStore(dataDir);
    stores.push(store);
    const alpha = store.getRoom("alpha");
    const beta = store.getRoom("beta");
    assert.equal(store.getRoom("alpha"), alpha);
    assert.notEqual(alpha.doc, beta.doc);
    alpha.doc.getMap("cells").set("A1", "alpha first");
    assert.equal(beta.doc.getMap("cells").has("A1"), false);
    beta.doc.getMap("cells").set("A1", "beta only");
    alpha.doc.getMap("cells").set("A1", "alpha latest");
    alpha.doc.getMap("cells").set("B2", { raw: "=1+2" });
    assert.equal(beta.doc.getMap("cells").has("B2"), false);
    assert.equal(alpha.doc.getMap("cells").get("A1"), "alpha latest");
    assert.equal(beta.doc.getMap("cells").get("A1"), "beta only");
    assert.equal(alpha.path, join(dataDir, "alpha.bin"));
    assert.equal(beta.path, join(dataDir, "beta.bin"));
    assert.deepEqual((await readdir(dataDir)).sort(), ["alpha.bin", "beta.bin"]);

    const persisted = new Y.Doc();
    try {
      Y.applyUpdate(persisted, await readFile(alpha.path));
      assert.deepEqual(persisted.getMap("cells").toJSON(), alpha.doc.getMap("cells").toJSON());
    } finally {
      persisted.destroy();
    }
    const expectedAlpha = alpha.doc.getMap("cells").toJSON();
    const expectedBeta = beta.doc.getMap("cells").toJSON();
    for (const room of store.rooms.values()) room.doc.destroy();
    store.rooms.clear();

    const reloaded = createRoomStore(dataDir);
    stores.push(reloaded);
    const restoredAlpha = reloaded.getRoom("alpha");
    const restoredBeta = reloaded.getRoom("beta");
    assert.deepEqual(restoredAlpha.doc.getMap("cells").toJSON(), expectedAlpha);
    assert.deepEqual(restoredBeta.doc.getMap("cells").toJSON(), expectedBeta);
    assert.equal(restoredAlpha.clients.size, 0);
    restoredAlpha.doc.getMap("cells").set("C3", "after reload");
    const nextStore = createRoomStore(dataDir);
    stores.push(nextStore);
    assert.equal(nextStore.getRoom("alpha").doc.getMap("cells").get("C3"), "after reload");
    assert.equal(nextStore.getRoom("beta").doc.getMap("cells").has("C3"), false);
  } finally {
    for (const store of stores) for (const room of store.rooms.values()) room.doc.destroy();
    await rm(root, { recursive: true, force: true });
  }
});

async function withStaticServer(run: (origin: string, root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "collab-static-"));
  const server: Server = createServer((req, res) => serveStatic(req, res, root));
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, root);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(root, { recursive: true, force: true });
  }
}

test("static HTTP serves resource contents and MIME types, with SPA fallback", async () => {
  await withStaticServer(async (origin, root) => {
    const dist = join(root, "apps/web/dist");
    await mkdir(dist, { recursive: true });
    const index = "<!doctype html><title>SPA shell</title>";
    const assets = [
      ["index.html", "text/html; charset=utf-8", index],
      ["app.js", "text/javascript", "console.log('asset');"],
      ["app.css", "text/css", "body { color: green; }"],
      ["icon.svg", "image/svg+xml", '<svg xmlns="http://www.w3.org/2000/svg"/>'],
      ["file.bin", "application/octet-stream", "binary payload"],
      ["space name.js", "text/javascript", "// encoded filename"],
    ];
    for (const [name, , body] of assets) await writeFile(join(dist, name), body);
    for (const [name, mime, body] of assets) {
      const response = await fetch(`${origin}/${encodeURIComponent(name)}?v=1`);
      assert.equal(response.status, 200, name);
      assert.equal(response.headers.get("content-type"), mime, name);
      assert.equal(await response.text(), body, name);
    }
    // An existing extensionless file still resolves to the SPA shell.
    await writeFile(join(dist, "dashboard"), "not the SPA");
    for (const path of ["/", "/dashboard", "/workbooks/123", "/missing.js"]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8", path);
      assert.equal(await response.text(), index, path);
    }
  });
});

test("missing web builds return 404 without terminating the HTTP server", async () => {
  await withStaticServer(async (origin) => {
    for (const path of ["/", "/workbooks/123", "/app.js"]) {
      const response = await fetch(origin + path);
      assert.equal(response.status, 404, path);
      assert.equal(
        await response.text(),
        "Run vp run build, or use the Vite+ dev server on port 5173.",
      );
    }
  });
});
