import { createApp } from "../packages/sdk/src/app";
import { expect, test } from "vite-plus/test";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { WebSocket } from "ws";
import * as Y from "yjs";
import { createWorkspaceApi } from "../packages/sdk/src/workspace/api";

interface Collaborator {
  userId: number;
  name: string;
  worksheetId: number;
  row: number;
  col: number;
  anchorRow?: number;
  anchorCol?: number;
  editing?: boolean;
}

async function withPresence(
  run: (
    connect: (
      id: number,
      name: string,
      room?: string,
    ) => Promise<{
      socket: WebSocket;
      users: () => Collaborator[];
    }>,
  ) => Promise<void>,
) {
  const docs = new Map<string, Y.Doc>();
  const api = createWorkspaceApi((id) => {
    if (!docs.has(id)) docs.set(id, new Y.Doc());
    return { doc: docs.get(id)! };
  });
  const server = createServer(createApp({ projectRoot: process.cwd(), workspace: api }));
  api.install(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const sockets: WebSocket[] = [];
  const origin = "ws://127.0.0.1:" + (server.address() as AddressInfo).port;
  const connect = async (id: number, name: string, room = "presence-test") => {
    const params = new URLSearchParams({ room, userId: String(id), name });
    const socket = new WebSocket(origin + "/api/sheets/9/ws?" + params);
    sockets.push(socket);
    let current: Collaborator[] = [];
    socket.on("message", (bytes) => {
      const payload = Buffer.isBuffer(bytes)
        ? bytes
        : Array.isArray(bytes)
          ? Buffer.concat(bytes)
          : Buffer.from(bytes);
      const message = JSON.parse(payload.toString());
      if (message.type === "presence") current = message.collaborators;
    });
    await once(socket, "open");
    return { socket, users: () => current };
  };
  try {
    await run(connect);
  } finally {
    for (const socket of sockets) socket.terminate();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const doc of docs.values()) doc.destroy();
  }
}

test("six collaborators join and independently broadcast selections and editing", async () => {
  await withPresence(async (connect) => {
    const peers: Awaited<ReturnType<typeof connect>>[] = [];
    for (let n = 1; n <= 6; n++) peers.push(await connect(n, "测试者" + n));
    await expect.poll(() => peers[0].users().length).toBe(6);
    for (let n = 0; n < peers.length; n++) {
      peers[n].socket.send(
        JSON.stringify({
          type: "cursor",
          worksheetId: n < 3 ? 1 : 2,
          row: n + 3,
          col: n + 1,
          anchorRow: n,
          anchorCol: 0,
          editing: n % 2 === 0,
        }),
      );
    }
    await expect.poll(() => peers[0].users().map(({ row }) => row)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(peers[0].users().map(({ name }) => name)).toEqual(
      Array.from({ length: 6 }, (_, n) => "测试者" + (n + 1)),
    );
    expect(peers[0].users().map(({ editing }) => editing)).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
    expect(peers[0].users().map(({ worksheetId }) => worksheetId)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(peers[0].users().map(({ anchorRow }) => anchorRow)).toEqual([0, 1, 2, 3, 4, 5]);
    peers[1].socket.send(JSON.stringify({ type: "cursor", editing: true }));
    await expect.poll(() => peers[0].users().find((user) => user.userId === 2)?.editing).toBe(true);
    peers[1].socket.send(JSON.stringify({ type: "cursor", editing: false }));
    await expect
      .poll(() => peers[0].users().find((user) => user.userId === 2)?.editing)
      .toBe(false);
  });
});

test("rooms isolate presence and closing a tab removes its selection", async () => {
  await withPresence(async (connect) => {
    const first = await connect(1, "林晓");
    const second = await connect(2, "陈默");
    const isolated = await connect(3, "周宁", "other-room");
    await expect.poll(() => first.users().length).toBe(2);
    await expect.poll(() => isolated.users().map((user) => user.name)).toEqual(["周宁"]);
    second.socket.close();
    await expect.poll(() => first.users().map((user) => user.name)).toEqual(["林晓"]);
  });
});

test("reconnecting a renamed collaborator replaces the old presence", async () => {
  await withPresence(async (connect) => {
    const observer = await connect(1, "观察者");
    const original = await connect(2, "访客222");
    await expect.poll(() => observer.users().length).toBe(2);
    original.socket.close();
    await expect.poll(() => observer.users().length).toBe(1);
    await connect(2, "陈晨");
    await expect.poll(() => observer.users().find((user) => user.userId === 2)?.name).toBe("陈晨");
    expect(observer.users().filter((user) => user.userId === 2)).toHaveLength(1);
  });
});

test("invalid coordinates do not replace the last valid selection", async () => {
  await withPresence(async (connect) => {
    const observer = await connect(1, "观察者");
    const editor = await connect(2, "编辑者");
    editor.socket.send(JSON.stringify({ type: "cursor", worksheetId: 1, row: 5, col: 3 }));
    await expect.poll(() => observer.users().find((user) => user.userId === 2)?.row).toBe(5);
    editor.socket.send(JSON.stringify({ type: "cursor", row: -1, col: 1.5, anchorRow: "2" }));
    await expect
      .poll(() => {
        const user = observer.users().find((user) => user.userId === 2);
        return [user?.row, user?.col, user?.anchorRow];
      })
      .toEqual([5, 3, undefined]);
  });
});

test("tabs sharing one user keep one avatar and use the latest active cursor without disconnecting each other", async () => {
  await withPresence(async (connect) => {
    const observer = await connect(1, "观察者");
    const firstTab = await connect(42, "林晓");
    const secondTab = await connect(42, "林晓");
    await expect.poll(() => observer.users().filter((user) => user.userId === 42).length).toBe(1);
    expect(observer.users()).toHaveLength(2);
    firstTab.socket.send(
      JSON.stringify({ type: "cursor", worksheetId: 1, row: 4, col: 2, editing: true }),
    );
    await expect.poll(() => observer.users().find((user) => user.userId === 42)?.row).toBe(4);
    secondTab.socket.send(
      JSON.stringify({ type: "cursor", worksheetId: 1, row: 8, col: 3, editing: false }),
    );
    await expect.poll(() => observer.users().find((user) => user.userId === 42)?.row).toBe(8);
    expect(observer.users().filter((user) => user.userId === 42)).toHaveLength(1);
    secondTab.socket.close();
    await expect.poll(() => observer.users().find((user) => user.userId === 42)?.row).toBe(4);
    expect(observer.users().find((user) => user.userId === 42)?.editing).toBe(true);
    firstTab.socket.send(JSON.stringify({ type: "cursor", row: 6 }));
    await expect.poll(() => observer.users().find((user) => user.userId === 42)?.row).toBe(6);
    firstTab.socket.close();
    await expect.poll(() => observer.users().map((user) => user.userId)).toEqual([1]);
  });
});
