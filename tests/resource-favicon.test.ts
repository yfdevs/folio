import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { serveStatic } from "../packages/sdk/src/http/static";

test("initial HTML selects the resource favicon and PNG assets have the correct content type", async () => {
  const directory = await mkdtemp(join(tmpdir(), "collab-icons-"));
  const dist = join(directory, "apps/web/dist");
  await mkdir(dist, { recursive: true });
  await writeFile(
    join(dist, "index.html"),
    '<link rel="icon" type="image/png" href="/favicon.png">',
  );
  await writeFile(join(dist, "favicon-doc.png"), "icon bytes");
  const server = createServer((req, res) => serveStatic(req, res, directory));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No test port");
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    for (const [query, icon] of [
      ["?tool=doc", "favicon-doc.png"],
      ["docs/example", "favicon-doc.png"],
      ["sheets/example", "favicon-sheet.png"],
      ["folders/example", "favicon.png"],
      ["favorites", "favicon.png"],
      ["trash", "favicon.png"],
      ["recent", "favicon.png"],
      ["", "favicon.png"],
      ["?room=sheet", "favicon-sheet.png"],
      ["?view=home&tool=doc", "favicon.png"],
    ]) {
      const response = await fetch(origin + "/" + query);
      expect(response.headers.get("content-type")).toContain("text/html");
      expect(await response.text()).toContain(`href="/${icon}"`);
    }
    const asset = await fetch(origin + "/favicon-doc.png");
    expect(asset.headers.get("content-type")).toBe("image/png");
    expect(await asset.text()).toBe("icon bytes");
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(directory, { recursive: true, force: true });
  }
});
