import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    platform: "neutral",
    format: ["esm"],
    outDir: "dist",
    dts: true,
    sourcemap: true,
  },
  run: { tasks: { build: { command: "vp pack", dependsOn: ["typecheck"] } } },
});
