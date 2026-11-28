import { test } from "vite-plus/test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { WebSocket } from "ws";
import * as Y from "yjs";

test(
  "two WebSocket clients sync and data survives server restart",
  { timeout: 20000 },
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "tongge-test-"));
    let child: ChildProcess | undefined;
    const clients: WebSocket[] = [];
    async function start() {
      child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/index.ts"], {
        env: { ...process.env, PORT: "3197", DATA_DIR: dir },
        stdio: ["ignore", "pipe", "pipe"],
      });
      await new Promise<void>((resolve, reject) => {
        child!.stdout!.on("data", (data) => {
          if (String(data).includes("Collaboration server")) resolve();
        });
        child!.on("error", reject);
        child!.on("exit", (code) => reject(new Error(`server exited ${code}`)));
      });
    }
    async function client() {
      const ws = new WebSocket("ws://localhost:3197/sync?room=test-room");
      clients.push(ws);
      const initial = once(ws, "message");
      await once(ws, "open");
      const [bytes] = await initial;
      const doc = new Y.Doc();
      Y.applyUpdate(doc, new Uint8Array(bytes));
      return { ws, doc };
    }
    try {
      await start();
      const a = await client(),
        b = await client();
      a.doc.getMap("cells").set("main:A1", { raw: "persistent" });
      const remote = once(b.ws, "message"),
        saved = once(a.ws, "message");
      a.ws.send(Y.encodeStateAsUpdate(a.doc));
      const [bytes] = await remote;
      Y.applyUpdate(b.doc, new Uint8Array(bytes));
      await saved;
      assert.equal((b.doc.getMap("cells").get("main:A1") as { raw: string }).raw, "persistent");
      const exited = once(child!, "exit");
      child!.kill();
      await exited;
      await start();
      const c = await client();
      assert.equal((c.doc.getMap("cells").get("main:A1") as { raw: string }).raw, "persistent");
      a.doc.destroy();
      b.doc.destroy();
      c.doc.destroy();
    } finally {
      for (const ws of clients) ws.terminate();
      if (child && !child.killed) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
      await rm(dir, { recursive: true, force: true });
    }
  },
);
