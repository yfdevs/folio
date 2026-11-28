import ts from "typescript";

/** Convert the upstream Chinese source strings to direct UI copy. */
export function chineseOnly(source, filename = "source.tsx") {
  const ast = ts.createSourceFile(
    filename,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const edits = [];
  function expression(node) {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === "t") {
      if (node.arguments.length === 1) return "(" + expression(node.arguments[0]) + ")";
      const [message, vars] = node.arguments;
      if (!ts.isStringLiteral(message) || !ts.isObjectLiteralExpression(vars))
        throw new Error("Unsupported message: " + node.getText(ast));
      const values = new Map(
        vars.properties.map((property) => {
          if (ts.isShorthandPropertyAssignment(property))
            return [property.name.text, property.name.text];
          if (ts.isPropertyAssignment(property))
            return [
              property.name.getText(ast).replace(/["']/g, ""),
              expression(property.initializer),
            ];
          throw new Error("Unsupported message variable");
        }),
      );
      const parts = message.text
        .split(/(\{[^{}]+\})/g)
        .filter(Boolean)
        .map((part) =>
          /^\{[^{}]+\}$/.test(part) && values.has(part.slice(1, -1))
            ? "String(" + values.get(part.slice(1, -1)) + ")"
            : JSON.stringify(part),
        );
      return "(" + parts.join(" + ") + ")";
    }
    const nested = [];
    function scan(child) {
      if (ts.isCallExpression(child) && child.expression.getText(ast) === "t")
        nested.push({
          start: child.getStart(ast) - node.getStart(ast),
          end: child.end - node.getStart(ast),
          text: expression(child),
        });
      else ts.forEachChild(child, scan);
    }
    ts.forEachChild(node, scan);
    let text = node.getText(ast);
    for (const edit of nested.sort((a, b) => b.start - a.start))
      text = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
    return text;
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) && /(?:^|\/)i18n(?:\/|$)/.test(node.moduleSpecifier.text)) {
      edits.push({ start: node.getStart(ast), end: node.end, text: "" });
      return;
    }
    if (
      ts.isVariableStatement(node) &&
      node.declarationList.declarations.some(
        (declaration) =>
          declaration.initializer &&
          ts.isCallExpression(declaration.initializer) &&
          declaration.initializer.expression.getText(ast) === "useI18n",
      )
    ) {
      edits.push({ start: node.getStart(ast), end: node.end, text: "" });
      return;
    }
    if (ts.isCallExpression(node) && node.expression.getText(ast) === "t") {
      edits.push({ start: node.getStart(ast), end: node.end, text: expression(node) });
      return;
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start))
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  return result.replace(/, locale\]/g, "]").replace(/\n\s*t,\s*\n/g, "\n");
}
