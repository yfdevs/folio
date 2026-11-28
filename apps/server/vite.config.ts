import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: {
    entry: ["src/index.ts"],
    platform: "node",
    format: ["esm"],
    outDir: "dist",
    dts: false,
    sourcemap: true,
    deps: { alwaysBundle: [/^@folio\/core(?:\/|$)/] },
    outExtensions: () => ({ js: ".mjs" }),
  },
  run: {
    tasks: {
      build: {
        command: "vp pack",
        dependsOn: ["typecheck", { task: "build", from: "dependencies" }],
      },
    },
  },
});
