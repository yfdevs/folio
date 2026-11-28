import { defineConfig } from "vite-plus";
import { readFileSync } from "node:fs";
const customizedUi = new Set([
  "pages/sheet/sheet-selection-stats-bar.tsx",
  "pages/resource-type-notice.tsx",
  "pages/sheet/sheet-column-filter.tsx",
  "pages/sheet/sheet-ai-popover.tsx",
  "pages/sheet/sheet-toolbar.tsx",
  "pages/sheet/sheet-formula-bar-autocomplete.tsx",
  "pages/sheet/sheet-chart-overlay.tsx",
  "pages/sheet/sheet-gpu-layer.tsx",
  "components/select.tsx",
  "components/brand.tsx",
  "components/resource-icons.tsx",
  "pages/sheet/sheet-analytics-panels.tsx",
  "pages/sheet/sheet-panels.tsx",
  "pages/sheet/sheet-history-panel.tsx",
  "pages/sheet/sheet-print-dialog.tsx",
  "pages/sheet/sheet-cell-image.tsx",
  "pages/sheet/sheet-sparkline.tsx",
  "components/share-dialog.tsx",
  "components/share-permissions.tsx",
  "components/share-link-controls.tsx",
  "components/ui/ask.tsx",
]);
const upstreamManifest = JSON.parse(
  readFileSync(new URL("./packages/ui/SOURCE.json", import.meta.url), "utf8"),
) as { files: { path: string }[] };
const preservedUi = upstreamManifest.files
  .filter((file) => !customizedUi.has(file.path))
  .map((file) => "packages/ui/src/" + file.path);
export default defineConfig({
  defaultPackage: "./apps/web",
  fmt: {
    ignorePatterns: preservedUi,
  },
  lint: {
    ignorePatterns: preservedUi,
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  test: { include: ["tests/**/*.test.ts"] },
  run: {
    tasks: {
      "verify:workspace": {
        command: [
          "vp check",
          "node scripts/audit-overlays.mjs",
          "node scripts/audit-icons.mjs",
          "vp test run",
        ],
        dependsOn: ["@folio/web#build", "@folio/server#build", "@folio/client#build"],
        cache: false,
      },
    },
  },
});
