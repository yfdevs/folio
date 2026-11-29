import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const exec = promisify(execFile);
const packageRoot = fileURLToPath(new URL("../", import.meta.url));
const directory = await mkdtemp(join(tmpdir(), "server-package-"));
const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const options = { cwd: directory, maxBuffer: 8 * 1024 * 1024, timeout: 60000 };
try {
  // The build task has already run. Avoid recursively rebuilding while packing for verification.
  await exec(
    command,
    ["--config.ignore-scripts=true", "pack", "--out", join(directory, "sdk.tgz")],
    {
      ...options,
      cwd: packageRoot,
    },
  );
  const archive = (await readdir(directory)).find((name) => name.endsWith(".tgz"));
  assert.ok(archive, "Package archive was not generated");
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      packageManager: JSON.parse(
        await readFile(new URL("../../../package.json", import.meta.url), "utf8"),
      ).packageManager,
      dependencies: { "@folio/sdk": `file:./${archive}` },
    }),
  );
  await exec(
    command,
    ["install", "--prefer-offline", "--ignore-scripts", "--ignore-workspace"],
    options,
  );
  const esm = `
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { once } from 'node:events';
const signals = ['SIGINT', 'SIGTERM'].map(s => process.listenerCount(s));
const { startServer, createClient } = await import('@folio/sdk');
assert.deepEqual(['SIGINT', 'SIGTERM'].map(s => process.listenerCount(s)), signals);
assert.equal(existsSync('collab-data'), false, 'Import must not create data');
let server = await startServer({ port: 0 });
try {
  assert.equal(server.host, '0.0.0.0');
  assert.equal(server.dataDir, resolve('collab-data'));
  const html = await (await fetch(server.baseUrl + '/')).text();
  assert.ok(html.includes('<title>Folio</title>'));
  const asset = html.match(/src="([^"]+\\.js)"/)[1];
  const script = await fetch(new URL(asset, server.baseUrl));
  assert.equal(script.status, 200);
  assert.ok((await script.text()).length > 1000);
  const folder = await server.drive.create({kind: 'folder', name: '业务'});
  const file = await server.drive.create({kind: 'sheet', name: '订单', parentId: folder.id});
  const client = await server.drive.openWorkbook(file.id);
  assert.equal((await server.drive.list({recursive: true})).total, 2);
  await server.drive.move(file.id, null);
  for (const path of ['/docs/' + file.id, '/sheets/' + file.id, '/folders/' + folder.id, '/favorites', '/trash', '/recent']) {
    const response = await fetch(server.baseUrl + path);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes('<title>Folio</title>'));
  }
  const workbook = await client.getWorkbook();
  const id = workbook.sheets[0].id;
  await client.writeValues(id, 'A1', [['编号', '金额'], ['P001', 128]]);
  assert.equal((await client.listRecords(id)).records[0].values['编号'], 'P001');
  const fromExport = createClient({ baseUrl: server.baseUrl, documentId: file.id });
  assert.equal((await fromExport.getWorkbook()).nodeId, workbook.nodeId);
  const require = createRequire(import.meta.resolve('@folio/sdk'));
  const { WebSocket } = require('ws');
  const socket = new WebSocket(server.baseUrl.replace('http', 'ws') + '/api/documents/installed-doc/ws');
  const initial = once(socket, 'message');
  await once(socket, 'open');
  const [, binary] = await initial;
  assert.equal(binary, true);
  const disconnected = once(socket, 'close');
  const closing = server.stop();
  assert.equal(server.stop(), closing);
  await closing;
  await disconnected;
  server = await startServer({ port: server.port });
  assert.equal((await server.createClient(file.id).listRecords(id)).records[0].values['金额'], '128');
} finally { await server.stop(); }
console.log('Installed ESM: editor, assets, API, WebSocket, persistence and close passed');
`;
  await writeFile(join(directory, "verify.mjs"), esm);
  const checked = await exec(process.execPath, ["verify.mjs"], options);
  console.log(checked.stdout.trim());
  const cjs = `const assert = require('node:assert/strict');
const { startServer } = require('@folio/sdk');
(async () => {
  const server = await startServer({ port: 0, dataDir: './cjs-data' });
  try {
    assert.equal((await fetch(server.baseUrl)).status, 200);
    const file = await server.drive.create({kind: 'sheet', name: 'CommonJS'});
    assert.equal((await server.createClient(file.id).getWorkbook()).title, 'CommonJS');
  } finally { await server.stop(); }
  console.log('Installed CommonJS: bundled editor and client passed');
})().catch(error => { console.error(error); process.exitCode = 1; });`;
  const common = await exec(process.execPath, ["--input-type=commonjs", "-e", cjs], options);
  console.log(common.stdout.trim());
  const consumer = `import { startServer, createClient, ApiError, type Client, type ServerOptions, type RunningServer } from '@folio/sdk';
const options: ServerOptions = { dataDir: './data', serveEditor: false, editorDir: './editor' };
const remote: Client = createClient({ baseUrl: 'http://127.0.0.1:3001', documentId: 'a'.repeat(32) });
async function example(server: RunningServer) {
  const item = await server.drive.create({kind: 'sheet', name: 'Orders'});
  const client: Client = await server.drive.openWorkbook(item.id);
  await server.drive.list({recursive: true, view: 'recent'});
  const baseUrl: string = server.baseUrl;
  const urls: readonly string[] = server.lanUrls;
  await client.renameWorkbook('Orders');
  await client.clearValues(1, 'A2:C5');
  await client.clearRecords(1, [2]);
  await client.updateStructure(1, { op: 'insert_row', index: 2 });
  await server.stop();
  return { baseUrl, urls };
}
void options; void remote; void example; void startServer; void ApiError;`;
  await writeFile(join(directory, "consumer.mts"), consumer);
  await writeFile(join(directory, "consumer.cts"), consumer);
  const compiler = fileURLToPath(
    new URL("../../../node_modules/typescript7/bin/tsc", import.meta.url),
  );
  await exec(
    process.execPath,
    [
      compiler,
      "--noEmit",
      "--strict",
      "--skipLibCheck",
      "--target",
      "ES2022",
      "--module",
      "NodeNext",
      "--moduleResolution",
      "NodeNext",
      "consumer.mts",
      "consumer.cts",
    ],
    options,
  );
  console.log("Installed TypeScript: ESM and CommonJS public declarations passed");
  const help = await exec(command, ["exec", "collab-service", "--help"], options);
  assert.match(help.stdout, /Usage: collab-service/);
  // Exercise the installed executable, including signal-driven shutdown.
  const cliPath = join(directory, "node_modules", "@folio", "sdk", "dist", "cli.mjs");
  const child = spawn(process.execPath, [cliPath, "--data-dir", "./cli-data", "--port", "0"], {
    cwd: directory,
  });
  let stderr = "";
  child.stderr.on("data", (bytes) => {
    stderr += bytes;
  });
  const exited = once(child, "exit");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 10000);
  try {
    const url = await new Promise((resolve, reject) => {
      let output = "";
      child.on("error", reject);
      child.on("exit", () => reject(new Error(`CLI exited before readiness: ${stderr}`)));
      child.stdout.on("data", (bytes) => {
        output += bytes;
        const match = output.match(/Server: (http:\/\/[^\s]+)/);
        if (match) resolve(match[1]);
      });
    });
    assert.equal((await fetch(url)).status, 200);
    child.kill("SIGTERM");
    const [code] = await exited;
    assert.equal(code, 0, stderr);
  } finally {
    clearTimeout(timeout);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await exited;
  }
  const invalid = await exec(process.execPath, [cliPath, "--port", "invalid"], options).then(
    () => {
      throw new Error("Invalid CLI configuration unexpectedly succeeded");
    },
    (error) => error,
  );
  assert.equal(invalid.code, 1);
  assert.match(invalid.stderr, /port/);
  console.log("Installed CLI: start, validation and SIGTERM shutdown passed");
} catch (error) {
  if (error.stdout) console.error(error.stdout);
  if (error.stderr) console.error(error.stderr);
  throw error;
} finally {
  await rm(directory, { recursive: true, force: true });
}
