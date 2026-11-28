import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createWorkspaceServer } from "./server";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));
const dataDir = resolve(process.env.DATA_DIR || resolve(projectRoot, "data"));
const port = Number(process.env.PORT || 3001);
const app = createWorkspaceServer({ projectRoot, dataDir });
const { server } = app;
server.listen(port, "0.0.0.0", () => console.log(`Collaboration server http://localhost:${port}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void app.close().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  });
}
