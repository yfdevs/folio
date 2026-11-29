import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: { index: "src/index.ts", cli: "src/cli.ts" },
    platform: "node",
    format: ["esm", "cjs"],
    outDir: "dist",
    dts: { eager: true, tsconfig: "../../tsconfig.sdk.json" },
    sourcemap: true,
    deps: {
      alwaysBundle: [/^@folio\/(?:core|client)(?:\/|$)/, /^@zseven-w\//],
    },
  },
  run: {
    tasks: {
      build: {
        command: "vp pack && node scripts/copy-web.mjs",
        dependsOn: ["typecheck", "@folio/web#build", "@folio/client#build"],
        cache: false,
      },
      "verify:package": {
        command: "node scripts/verify-package.mjs",
        dependsOn: ["build"],
        cache: false,
      },
    },
  },
});
