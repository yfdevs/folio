import { expect, test } from "vite-plus/test";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
function sources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? sources(path) : /\.[cm]?tsx?$/.test(path) ? [path] : [];
  });
}
function parse(path: string) {
  return ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
}
function dependencies(file: ts.SourceFile) {
  const result: { specifier: string; typeOnly: boolean }[] = [];
  function visit(node: ts.Node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const typeOnly = ts.isImportDeclaration(node)
        ? !!node.importClause &&
          (node.importClause.isTypeOnly ||
            (!node.importClause.name &&
              !!node.importClause.namedBindings &&
              ts.isNamedImports(node.importClause.namedBindings) &&
              node.importClause.namedBindings.elements.length > 0 &&
              node.importClause.namedBindings.elements.every((item) => item.isTypeOnly)))
        : node.isTypeOnly ||
          (!!node.exportClause &&
            ts.isNamedExports(node.exportClause) &&
            node.exportClause.elements.length > 0 &&
            node.exportClause.elements.every((item) => item.isTypeOnly));
      result.push({ specifier: node.moduleSpecifier.text, typeOnly });
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      result.push({ specifier: node.argument.literal.text, typeOnly: true });
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      result.push({ specifier: node.arguments[0].text, typeOnly: false });
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      node.moduleReference.expression &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      result.push({ specifier: node.moduleReference.expression.text, typeOnly: node.isTypeOnly });
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return result;
}
function isUi(path: string, specifier: string) {
  return (
    /^@folio\/(?:ui|components)(?:\/|$)/.test(specifier) ||
    (specifier.startsWith(".") &&
      /^packages\/(?:ui|components)\//.test(relative(root, resolve(dirname(path), specifier))))
  );
}

test("technical identifiers and source paths stay independent of the product package name", () => {
  const packageName = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).name;
  const branded = new RegExp(packageName, "i");
  const violations: string[] = [];
  for (const directory of [
    "apps/server/src",
    "apps/web/src",
    "packages/client/src",
    "packages/sdk/src",
    "packages/core/src",
    "packages/components/src",
    "packages/ui/src",
  ]) {
    for (const path of sources(resolve(root, directory))) {
      const name = relative(root, path);
      if (branded.test(name)) violations.push(name);
      const visit = (node: ts.Node) => {
        if (ts.isIdentifier(node) && branded.test(node.text))
          violations.push(`${name}: ${node.text}`);
        ts.forEachChild(node, visit);
      };
      visit(parse(path));
    }
  }
  expect(violations).toEqual([]);
});

test("core has no UI, web, or React dependencies", () => {
  const violations: string[] = [];
  for (const path of sources(resolve(root, "packages/core/src"))) {
    for (const { specifier } of dependencies(parse(path))) {
      if (
        isUi(path, specifier) ||
        /^(?:react|react-dom|@types\/react|@types\/react-dom)(?:\/|$)/.test(specifier) ||
        (specifier.startsWith(".") &&
          relative(root, resolve(dirname(path), specifier)).startsWith("apps/web/"))
      ) {
        violations.push(`${relative(root, path)}: ${specifier}`);
      }
    }
  }
  const manifest = JSON.parse(readFileSync(resolve(root, "packages/core/package.json"), "utf8"));
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    for (const name of Object.keys(manifest[section] ?? {})) {
      if (
        /^(?:@folio\/(?:ui|components|web)|react|react-dom|@types\/react|@types\/react-dom)(?:\/|$)/.test(
          name,
        )
      )
        violations.push(`${section}: ${name}`);
    }
  }
  expect(violations).toEqual([]);
});

test.each(["apps/server", "packages/sdk"])("%s has no UI dependencies", (directory) => {
  const violations: string[] = [];
  for (const path of sources(resolve(root, directory, "src"))) {
    for (const { specifier } of dependencies(parse(path))) {
      if (isUi(path, specifier)) violations.push(`${relative(root, path)}: ${specifier}`);
    }
  }
  const manifest = JSON.parse(readFileSync(resolve(root, directory, "package.json"), "utf8"));
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    for (const name of Object.keys(manifest[section] ?? {})) {
      if (/^@folio\/(?:ui|components)(?:\/|$)/.test(name)) violations.push(`${section}: ${name}`);
    }
  }
  expect(violations).toEqual([]);
});

test("sheet contracts contain only pure types and the public barrel reexports them as types", () => {
  const barrel = parse(resolve(root, "packages/core/src/sheet/index.ts"));
  for (const module of ["contracts", "history"]) {
    const file = parse(resolve(root, `packages/core/src/sheet/${module}.ts`));
    expect(
      file.statements.every(
        (node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node),
      ),
    ).toBe(true);
    const declarations = file.statements
      .map((node) => (node as ts.InterfaceDeclaration | ts.TypeAliasDeclaration).name.text)
      .sort();
    const exported = barrel.statements
      .flatMap((node) =>
        ts.isExportDeclaration(node) &&
        node.isTypeOnly &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === `./${module}` &&
        node.exportClause &&
        ts.isNamedExports(node.exportClause)
          ? node.exportClause.elements.map((item) => item.name.text)
          : [],
      )
      .sort();
    expect(exported).toEqual(declarations);
  }
});

test("foundation components have no application, core, or editor dependencies", () => {
  const violations: string[] = [];
  const directory = resolve(root, "packages/components/src");
  const forbidden = /^(?:@folio\/(?:ui|core|web|server)|@tiptap\/|@zseven-w\/)/;
  for (const path of sources(directory)) {
    for (const { specifier } of dependencies(parse(path))) {
      if (
        forbidden.test(specifier) ||
        (specifier.startsWith(".") &&
          relative(directory, resolve(dirname(path), specifier)).startsWith(".."))
      )
        violations.push(`${relative(root, path)}: ${specifier}`);
    }
  }
  const manifest = JSON.parse(
    readFileSync(resolve(root, "packages/components/package.json"), "utf8"),
  );
  for (const section of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    for (const name of Object.keys(manifest[section] ?? {})) {
      if (forbidden.test(name)) violations.push(`${section}: ${name}`);
    }
  }
  expect(violations).toEqual([]);
});
