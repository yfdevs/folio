import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    platform: "neutral",
    format: ["esm"],
    outDir: "dist",
    dts: { eager: true, tsconfig: "../../tsconfig.client.json" },
    sourcemap: true,
    deps: { alwaysBundle: [/^@folio\/core(?:\/|$)/] },
  },
  run: { tasks: { build: { command: "vp pack", dependsOn: ["typecheck"] } } },
});
