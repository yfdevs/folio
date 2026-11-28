import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { resolve, extname } from "node:path";

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
};

export function serveStatic(req: IncomingMessage, res: ServerResponse, projectRoot: string) {
  const root = resolve(projectRoot, "apps/web/dist");
  const pathname = new URL(req.url || "/", "http://localhost").pathname;
  let file = resolve(root, "." + decodeURIComponent(pathname));
  if (!file.startsWith(root + "\\") && !file.startsWith(root + "/"))
    file = resolve(root, "index.html");
  if (!existsSync(file) || !extname(file)) file = resolve(root, "index.html");
  try {
    const content = readFileSync(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Run vp run build, or use the Vite+ dev server on port 5173.");
  }
}
