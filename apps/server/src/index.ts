import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "@folio/sdk";
import { existsSync } from "node:fs";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const server = await startServer({
  dataDir: process.env.DATA_DIR || resolve(projectRoot, "data"),
  host: process.env.HOST || "0.0.0.0",
  port: Number(process.env.PORT || 3001),
  editorDir: resolve(projectRoot, "apps/web/dist"),
  // Development serves the editor through Vite; production serves the built assets.
  serveEditor: existsSync(resolve(projectRoot, "apps/web/dist/index.html")),
});
console.log(`Collaboration server ${server.baseUrl}`);

for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    void server.stop().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  });
