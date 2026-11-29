import ts from "typescript";
import { readFileSync, readdirSync } from "node:fs";
const files = [];
function list(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const path = dir + "/" + item.name;
    if (item.isDirectory()) list(path);
    else if (path.endsWith(".tsx")) files.push(path);
  }
}
list("packages/ui/src/pages/sheet");
list("packages/ui/src/pages/doc");
list("packages/ui/src/components");
list("packages/components/src");
list("packages/ui/src/workbench");
const errors = [];
let menus = 0,
  surfaces = 0;
for (const path of files) {
  const text = readFileSync(path, "utf8");
  const ast = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function walk(n) {
    if (ts.isJsxOpeningElement(n)) {
      const tag = n.tagName.getText(ast);
      const attr = n.attributes.properties.find(
        (a) => ts.isJsxAttribute(a) && a.name.getText(ast) === "role",
      );
      const role = attr?.initializer?.text;
      const source = n.getText(ast);
      const line = ast.getLineAndCharacterOfPosition(n.pos).line + 1;
      if (["menu", "listbox"].includes(role)) {
        menus++;
        if (!/ui-menu|menuPanel|baseMenuCls/.test(source))
          errors.push(`${path}:${line} menu has independent styling`);
      }
      if (["dialog", "alertdialog"].includes(role)) {
        surfaces++;
        if (
          !/DialogSurface|DialogBackdrop/.test(tag) &&
          !/menuPanel|ui-surface|inset-0/.test(source)
        )
          errors.push(`${path}:${line} dialog has independent styling`);
      }
    }
    ts.forEachChild(n, walk);
  }
  walk(ast);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `Overlay audit passed: ${menus} menus/listboxes and ${surfaces} dialog surfaces use shared styling.`,
  );
