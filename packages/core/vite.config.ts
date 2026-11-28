import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: {
    entry: { index: "src/index.ts", sheet: "src/sheet/index.ts" },
    platform: "neutral",
    format: ["esm"],
    outDir: "dist",
    dts: true,
    sourcemap: true,
  },
  run: { tasks: { build: { command: "vp pack", dependsOn: ["typecheck"] } } },
});
