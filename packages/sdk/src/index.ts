import { existsSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Server } from "node:http";
import { networkInterfaces } from "node:os";
import { createClient, createDriveClient } from "@folio/client";
import type { Client, ClientOptions, DriveClient } from "@folio/client";
import { createWorkspaceServer } from "./server";

export { createClient, createDriveClient, ApiError } from "@folio/client";
export type * from "@folio/client";

export interface ServerOptions {
  /** Directory containing room files. Defaults to ./collab-data in the working directory. */
  dataDir?: string;
  /** Defaults to 0.0.0.0 for LAN access. Use 127.0.0.1 for local-only access. */
  host?: string;
  /** Defaults to 3001. Use 0 to let the operating system choose an available port. */
  port?: number;
  /** Serve the editor along with the API. Defaults to true. */
  serveEditor?: boolean;
  /** Override the bundled editor directory; must contain index.html. */
  editorDir?: string;
}

export interface RunningServer {
  /** Reachable local origin, including the actual listening port. */
  readonly baseUrl: string;
  readonly host: string;
  readonly port: number;
  readonly dataDir: string;
  /** LAN IPv4 origins discovered for an all-interface listener; empty for a loopback listener. */
  readonly lanUrls: readonly string[];
  /** Shared document directory: list, create, organize, recycle, and open workbooks by document ID. */
  readonly drive: DriveClient;
  /** Bind a data client to an existing shared directory document ID. Methods send HTTP requests. */
  createClient(
    workbookId: string,
    options?: Omit<ClientOptions, "baseUrl" | "room" | "documentId">,
  ): Client;
  /** Stop HTTP and collaborative connections; repeated calls return the same promise. */
  stop(): Promise<void>;
}

function directory(value: string | undefined, fallback: string, name: string) {
  if (value !== undefined && (typeof value !== "string" || !value.trim()))
    throw new TypeError(`${name} must be a non-empty directory path`);
  return resolve(value ?? fallback);
}

function isHostAddress(address: string, netmask: string) {
  const number = (value: string) =>
    value.split(".").reduce((result, octet) => (result << 8) | Number(octet), 0) >>> 0;
  const hostMask = ~number(netmask) >>> 0;
  const host = (number(address) & hostMask) >>> 0;
  // A network or broadcast address is not a client entry point. /31 and /32 have no such restriction.
  return hostMask <= 1 || (host !== 0 && host !== hostMask);
}

function listen(server: Server, port: number, host: string) {
  return new Promise<void>((resolve, reject) => {
    const failed = (error: Error) => {
      server.off("listening", ready);
      reject(error);
    };
    const ready = () => {
      server.off("error", failed);
      resolve();
    };
    server.once("error", failed);
    server.once("listening", ready);
    server.listen(port, host);
  });
}

/** Start an isolated instance. Importing this module never starts a server or installs process hooks. */
export async function startServer(options: ServerOptions = {}): Promise<RunningServer> {
  const host = options.host ?? "0.0.0.0";
  const port = options.port ?? 3001;
  if (typeof host !== "string" || !host.trim()) throw new TypeError("host must be non-empty");
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new RangeError("port must be an integer between 0 and 65535");
  if (options.serveEditor !== undefined && typeof options.serveEditor !== "boolean")
    throw new TypeError("serveEditor must be a boolean");
  const dataDir = directory(options.dataDir, "collab-data", "dataDir");
  // __dirname is available in the CommonJS build. ESM resolves relative to import.meta.url.
  const moduleDir =
    typeof __dirname === "string" ? __dirname : dirname(fileURLToPath(import.meta.url));
  const webDir =
    options.serveEditor === false
      ? false
      : directory(options.editorDir, resolve(moduleDir, "../web"), "editorDir");
  if (
    webDir &&
    (!existsSync(resolve(webDir, "index.html")) ||
      !statSync(resolve(webDir, "index.html")).isFile())
  )
    throw new Error(`Editor assets missing in ${webDir}; rebuild @folio/sdk or pass editorDir`);
  const runtime = createWorkspaceServer({ projectRoot: process.cwd(), dataDir, webDir });
  try {
    await listen(runtime.server, port, host);
  } catch (error) {
    await runtime.close();
    throw error;
  }
  const address = runtime.server.address();
  if (!address || typeof address === "string") {
    await runtime.close();
    throw new Error("Service did not open a TCP listener");
  }
  const localHost =
    address.address === "0.0.0.0"
      ? "127.0.0.1"
      : address.address === "::"
        ? "::1"
        : address.address;
  const url = `http://${localHost.includes(":") ? `[${localHost}]` : localHost}:${address.port}`;
  const lanUrls =
    address.address === "0.0.0.0" || address.address === "::"
      ? [
          ...new Set(
            Object.values(networkInterfaces()).flatMap((addresses) =>
              (addresses ?? [])
                .filter(
                  (entry) =>
                    !entry.internal &&
                    entry.family === "IPv4" &&
                    isHostAddress(entry.address, entry.netmask),
                )
                .map((entry) => `http://${entry.address}:${address.port}`),
            ),
          ),
        ]
      : localHost === "::1" || localHost.startsWith("127.")
        ? []
        : [url];
  return {
    baseUrl: url,
    host,
    port: address.port,
    dataDir,
    lanUrls,
    drive: createDriveClient({ baseUrl: url, managementKey: runtime.managementKey }),
    createClient: (workbookId, options = {}) =>
      createClient({ ...options, baseUrl: url, documentId: workbookId }),
    stop: runtime.close,
  };
}
