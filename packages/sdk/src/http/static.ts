import type { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { resolve, extname } from "node:path";

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

export function serveStatic(
  req: IncomingMessage,
  res: ServerResponse,
  projectRoot: string,
  webDir = resolve(projectRoot, "apps/web/dist"),
) {
  const root = resolve(webDir);
  const url = new URL(req.url || "/", "http://localhost");
  const pathname = url.pathname;
  let file = resolve(root, "." + decodeURIComponent(pathname));
  if (!file.startsWith(root + "\\") && !file.startsWith(root + "/"))
    file = resolve(root, "index.html");
  if (!existsSync(file) || !extname(file)) file = resolve(root, "index.html");
  try {
    let content: Buffer | string = readFileSync(file);
    if (extname(file) === ".html") {
      const kind = url.pathname.startsWith("/docs/")
        ? "doc"
        : url.pathname.startsWith("/sheets/")
          ? "sheet"
          : url.searchParams.get("view") === "home"
            ? "home"
            : url.searchParams.get("tool") === "doc"
              ? "doc"
              : url.searchParams.has("room")
                ? "sheet"
                : "home";
      content = content
        .toString()
        .replace(
          'href="/favicon.png"',
          `href="${kind === "home" ? "/favicon.png" : `/favicon-${kind}.png`}"`,
        );
    }
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream" });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Run vp run build, or use the Vite+ dev server on port 5173.");
  }
}
