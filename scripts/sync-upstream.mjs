import { existsSync, readFileSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, relative, join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import ts from "typescript";
import { applyProductBranding } from "./branding.mjs";
import { chineseOnly } from "./chinese-only.mjs";
const sourceArgument = process.argv.indexOf("--source");
const sourceRepository =
  sourceArgument >= 0 ? process.argv[sourceArgument + 1] : process.env.UPSTREAM_REPO;
const source = resolve(sourceRepository || ".", "apps/web/src"),
  target = resolve("packages/ui/src");
if (!process.argv.includes("--refresh")) {
  const manifest = JSON.parse(readFileSync(resolve("packages/ui/SOURCE.json"), "utf8"));
  for (const file of manifest.files) {
    const hash = createHash("sha256")
      .update(readFileSync(join(target, file.path)))
      .digest("hex");
    if (hash !== file.sha256) throw new Error(`Upstream source changed: ${file.path}`);
  }
  console.log(
    `Verified ${manifest.files.length} integrated upstream source files; commit ${manifest.commit}`,
  );
  process.exit(0);
}
if (!sourceRepository || !existsSync(source))
  throw new Error("Use --refresh --source <upstream repository directory> or set UPSTREAM_REPO.");
const seen = new Set(),
  external = new Set(),
  files = [];
function visit(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const text = readFileSync(file, "utf8"),
    rel = relative(source, file).replaceAll("\\", "/"),
    localRel = rel.replaceAll("feishu-select", "select").replaceAll("feishu-icons", "folio-icons"),
    out = join(target, localRel);
  mkdirSync(dirname(out), { recursive: true });
  const imports = [],
    replacements = [];
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  function collect(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      imports.push(node.moduleSpecifier.text);
      if (node.moduleSpecifier.text.startsWith("@/")) {
        let spec = relative(
          dirname(file),
          resolve(source, node.moduleSpecifier.text.slice(2)),
        ).replaceAll("\\", "/");
        if (!spec.startsWith(".")) spec = "./" + spec;
        replacements.push({
          start: node.moduleSpecifier.getStart(ast) + 1,
          end: node.moduleSpecifier.getEnd() - 1,
          text: spec,
        });
      }
    }
    ts.forEachChild(node, collect);
  }
  collect(ast);
  let integrated = text;
  for (const replacement of replacements.sort((a, b) => b.start - a.start))
    integrated =
      integrated.slice(0, replacement.start) + replacement.text + integrated.slice(replacement.end);
  if (rel === "pages/sheet/sheet-page.tsx")
    integrated = integrated.replaceAll('"已经保存到云端"', '"修改已保存"');
  integrated = applyProductBranding(integrated, rel);
  integrated = integrated
    .replaceAll("FeishuSelect", "Select")
    .replaceAll("feishu-select", "select")
    .replaceAll("feishu-icons", "folio-icons");
  let iconImport = relative(dirname(out), join(target, "components/icons")).replaceAll("\\", "/");
  if (!iconImport.startsWith(".")) iconImport = "./" + iconImport;
  integrated = integrated.replace(
    /from ["']lucide-react["']/g,
    "from " + JSON.stringify(iconImport),
  );
  integrated = chineseOnly(integrated, localRel);
  writeFileSync(out, integrated);
  files.push({
    path: localRel,
    ...(localRel !== rel ? { upstreamPath: rel } : {}),
    upstreamSha256: createHash("sha256").update(text).digest("hex"),
    sha256: createHash("sha256").update(integrated).digest("hex"),
  });
  for (const spec of imports) {
    if (/(?:^|\/)i18n(?:\/|$)/.test(spec)) continue;
    if (!spec.startsWith(".") && !spec.startsWith("@/")) {
      external.add(spec);
      continue;
    }
    const base = spec.startsWith("@/")
      ? resolve(source, spec.slice(2))
      : resolve(dirname(file), spec);
    const found = [base + ".ts", base + ".tsx", base + "/index.ts", base + "/index.tsx", base].find(
      (p) => existsSync(p) && /\.(ts|tsx|css)$/.test(p),
    );
    if (found) visit(found);
  }
}
visit(resolve(source, "pages/sheet/sheet-page.tsx"));
visit(resolve(source, "components/ui/ask.tsx"));
mkdirSync(dirname(join(target, "index.css")), { recursive: true });
copyFileSync(join(source, "index.css"), join(target, "index.css"));
files.push({
  path: "index.css",
  sha256: createHash("sha256")
    .update(readFileSync(join(source, "index.css")))
    .digest("hex"),
});
copyFileSync(resolve(sourceRepository, "LICENSE"), resolve("packages/ui/LICENSE"));
writeFileSync(
  resolve("packages/ui/SOURCE.json"),
  JSON.stringify(
    {
      repository: "https://github.com/ZSeven-W/jiange",
      commit: execFileSync("git", ["-C", resolve(sourceRepository), "rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      modifications: [
        "Internal @/ imports converted to relative module imports. Component behavior and styles retained.",
        "Document title and save-status copy adapted for Folio local hosting.",
        "Product labels, translations and Logo adapted for Folio; protocol identifiers and license notices retained.",
      ],
      files,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify(
    { files: files.length, external: [...external].sort((a, b) => a.localeCompare(b)) },
    null,
    2,
  ),
);
