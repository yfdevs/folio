import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: {
    entry: ["src/entry.ts"],
    platform: "browser",
    format: ["esm"],
    outDir: "dist",
    dts: true,
    sourcemap: true,
  },
  run: { tasks: { build: { command: "vp pack", dependsOn: ["typecheck"] } } },
});
