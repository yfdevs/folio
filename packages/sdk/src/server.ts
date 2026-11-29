import { createResourceApi } from "./resources/api";
import { createDocumentApi } from "./documents/api";
import { createServer } from "node:http";
import { createWorkspaceApi } from "./workspace/api";
import { createRoomStore } from "./collaboration/rooms";
import { installSyncUpgrade, installSyncConnections } from "./collaboration/sync";
import { createApp } from "./app";
import { createContentReader } from "./resources/content";

export interface ServerOptions {
  projectRoot: string;
  dataDir: string;
  webDir?: string | false;
}

interface ServerRuntime {
  app: ReturnType<typeof createApp>;
  server: ReturnType<typeof createServer>;
  roomStore: ReturnType<typeof createRoomStore>;
  close: () => Promise<void>;
  managementKey: string;
}

/** Compose the application without opening a port or changing process state. */
export function createWorkspaceServer({
  projectRoot,
  dataDir,
  webDir,
}: ServerOptions): ServerRuntime {
  const roomStore = createRoomStore(dataDir);
  const resources = createResourceApi(
    dataDir,
    (kind, id) => {
      if (kind === "doc") documents.disconnect(id);
      else if (kind === "sheet") workspace.disconnect(id);
      for (const client of roomStore.rooms.get(kind === "doc" ? `doc.${id}` : id)?.clients.keys() ??
        [])
        client.close(4004, "resource_deleted");
    },
    {
      read: createContentReader(dataDir, roomStore),
      create: (kind, id, name) => {
        if (kind === "doc") documents.rename(id, name);
        else workspace.rename(id, name);
      },
      rename: (kind, id, name) => {
        if (kind === "doc") documents.rename(id, name);
        else workspace.rename(id, name);
      },
    },
  );
  const workspace = createWorkspaceApi(
    roomStore.getRoom,
    (id) => resources.assertAccessible("sheet", id),
    (id) => resources.resolveId("sheet", id),
  );
  const documents = createDocumentApi(
    roomStore,
    (id) => resources.assertAccessible("doc", id),
    (id) => resources.resolveId("doc", id),
  );
  const app = createApp({ projectRoot, webDir, workspace, documents, resources });
  const server = createServer(app);
  const sync = installSyncUpgrade(server);
  workspace.install(server);
  documents.install(server);
  installSyncConnections(
    sync,
    roomStore,
    (id) => resources.assertAccessible("sheet", id),
    (id) => resources.resolveId("sheet", id),
  );
  let closing: Promise<void> | undefined;
  function close(): Promise<void> {
    if (closing) return closing;
    workspace.close();
    documents.close();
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
  return { app, server, roomStore, close, managementKey: resources.managementKey };
}
