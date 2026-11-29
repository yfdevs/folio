import { cpSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../../../apps/web/dist/", import.meta.url));
const destination = fileURLToPath(new URL("../web/", import.meta.url));
if (!existsSync(new URL("../../../apps/web/dist/index.html", import.meta.url)))
  throw new Error("Build @folio/web before packaging the service");
rmSync(destination, { recursive: true, force: true });
cpSync(source, destination, { recursive: true });
