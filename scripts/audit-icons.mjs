import { readdirSync, readFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
// These SVGs draw data or previews; interactive glyphs use the shared renderer.
const graphics = new Set([
  "packages/ui/src/pages/doc/doc-outline.tsx",
  "packages/ui/src/pages/doc/diagram/diagram-model.ts",
  "packages/ui/src/pages/doc/diagram/diagram-block.tsx",
  "packages/components/src/icons.tsx",
  "packages/ui/src/components/document-watermark.tsx",
  "packages/ui/src/pages/document-reference-graph.tsx",
  "packages/ui/src/pages/sheet/sheet-chart-overlay.tsx",
  "packages/ui/src/pages/sheet/sheet-sparkline.tsx",
  "packages/ui/src/pages/sheet/sheet-toolbar.tsx",
]);
const errors = [];
let files = 0;
function scan(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    if (["node_modules", "dist"].includes(item.name)) continue;
    const path = resolve(directory, item.name);
    if (item.isDirectory()) {
      scan(path);
      continue;
    }
    if (!/\.(?:tsx?|css)$/.test(item.name)) continue;
    files++;
    const name = relative(root, path).replaceAll("\\", "/");
    const source = readFileSync(path, "utf8");
    const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map((match) => match[1]);
    for (const imported of imports) {
      if (/lucide|material-symbols|react-icons|phosphor/.test(imported))
        errors.push(`${name}: non-Solar import ${imported}`);
      if (
        imported.startsWith("@iconify-icons/") &&
        (!imported.startsWith("@iconify-icons/solar/") ||
          (!imported.endsWith("-linear") &&
            imported !== "@iconify-icons/solar/menu-dots-vertical-bold"))
      )
        errors.push(`${name}: mixed icon style ${imported}`);
      if (imported.startsWith("@iconify-icons/") && name !== "packages/components/src/icons.tsx")
        errors.push(`${name}: import icons through the shared renderer`);
    }
    if (/<svg\b/.test(source) && !graphics.has(name)) errors.push(`${name}: unreviewed inline SVG`);
    if (/["'](?:✓|▾|▸|⚠|📎|🔒)["']/.test(source) || />[+−×]<\/button>/.test(source))
      errors.push(`${name}: text used as an action icon`);
  }
}
scan(resolve(root, "apps/web/src"));
scan(resolve(root, "packages/ui/src"));
scan(resolve(root, "packages/components/src"));
const library = readFileSync(resolve(root, "packages/components/src/icons.tsx"), "utf8");
const glyphs = [...library.matchAll(/from "@iconify-icons\/solar\/([^"/]+)"/g)];
const components = [
  ...library.matchAll(
    /export const \w+ = \/\* @__PURE__ \*\/ (?:createIcon|createSheetFormatIcon|createTextFormatIcon)\(/g,
  ),
];
if (
  !glyphs.length ||
  !library.includes('= "solar"') ||
  !library.includes("data-icon-family={family}")
)
  errors.push("Shared Solar renderer is missing");
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `Icon audit passed: ${files} source files, ${components.length} shared components, ${glyphs.length} Solar imports; only reviewed data graphics use inline SVG.`,
  );
