#!/usr/bin/env node
import { startServer, type ServerOptions } from "./index";

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`Usage: collab-service [options]

  --data-dir <path>  Data directory (default: ./collab-data)
  --host <address>   Listening host (default: 0.0.0.0 for LAN access)
  --port <number>    Port (default: 3001; 0 selects an available port)
  --no-web           Serve only the API and collaboration protocols
  --web-dir <path>   Serve a custom editor build
  -h, --help         Show this help`);
    return;
  }
  const options: ServerOptions = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--no-web") {
      options.serveEditor = false;
      continue;
    }
    if (!["--data-dir", "--host", "--port", "--web-dir"].includes(arg))
      throw new Error(`Unknown option: ${arg}`);
    const value = args[++i];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}`);
    if (arg === "--data-dir") options.dataDir = value;
    if (arg === "--host") options.host = value;
    if (arg === "--web-dir") options.editorDir = value;
    if (arg === "--port") {
      if (!/^\d+$/.test(value)) throw new Error("--port must be an integer between 0 and 65535");
      options.port = Number(value);
    }
  }
  const server = await startServer(options);
  const suffix = options.serveEditor === false ? "" : "/";
  console.log(`Server: ${server.baseUrl}${suffix}`);
  for (const url of server.lanUrls) console.log(`Network: ${url}${suffix}`);
  console.log(`Data: ${server.dataDir}`);
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.once(signal, () => {
      void server.stop().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
      });
    });
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
