import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: {
    entry: ["src/entry.ts", "src/pages/doc/doc-page.tsx", "src/workbench/workbench.tsx"],
    platform: "browser",
    format: ["esm"],
    outDir: "dist",
    dts: true,
    sourcemap: true,
  },
  run: { tasks: { build: { command: "vp pack", dependsOn: ["typecheck"] } } },
});
