import { createServer } from "node:http";
import { createWorkspaceApi } from "./workspace/api";
import { createRoomStore } from "./collaboration/rooms";
import { installSyncUpgrade, installSyncConnections } from "./collaboration/sync";
import { createApp } from "./app";

export interface ServerOptions {
  projectRoot: string;
  dataDir: string;
}

/** Compose the application without opening a port or changing process state. */
export function createWorkspaceServer({ projectRoot, dataDir }: ServerOptions) {
  const roomStore = createRoomStore(dataDir);
  const workspace = createWorkspaceApi(roomStore.getRoom);
  const app = createApp({ projectRoot, workspace });
  const server = createServer(app);
  const sync = installSyncUpgrade(server);
  workspace.install(server);
  installSyncConnections(sync, roomStore);
  let closing: Promise<void> | undefined;
  function close(): Promise<void> {
    if (closing) return closing;
    workspace.close();
    for (const client of sync.clients) client.terminate();
    const syncClosed = new Promise<void>((resolve) => sync.close(() => resolve()));
    const httpClosed = new Promise<void>((resolve, reject) => {
      if (!server.listening) return resolve();
      server.close((error) => (error ? reject(error) : resolve()));
      server.closeIdleConnections();
    });
    closing = Promise.all([syncClosed, httpClosed]).then(() => roomStore.close());
    return closing;
  }
  return { app, server, roomStore, close };
}
