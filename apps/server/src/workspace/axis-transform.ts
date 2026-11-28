import { parseFormulaAst, parseA1Token, parseColToken, type FormulaAst } from "@zseven-w/sheet-sdk";
import type { SheetSnapshot, SheetWorksheet, SheetMerge } from "@folio/core/sheet";

export type AxisChange = {
  axis: "row" | "col";
  kind: "insert" | "delete";
  index: number;
  count: number;
};
export function moveAxisPoint(value: number, change: AxisChange): number | null {
  if (change.kind === "insert") return value >= change.index ? value + change.count : value;
  if (value < change.index) return value;
  return value < change.index + change.count ? null : value - change.count;
}
export function moveAxisRange(
  start: number,
  end: number,
  change: AxisChange,
): [number, number] | null {
  const reversed = start > end;
  let low = Math.min(start, end),
    high = Math.max(start, end);
  if (change.kind === "insert") {
    if (change.index <= low) {
      low += change.count;
      high += change.count;
    } else if (change.index <= high) high += change.count;
  } else {
    const last = change.index + change.count - 1;
    if (low > last) {
      low -= change.count;
      high -= change.count;
    } else if (high >= change.index) {
      low = low < change.index ? low : change.index;
      high = high > last ? high - change.count : change.index - 1;
      if (high < low) return null;
    }
  }
  return reversed ? [high, low] : [low, high];
}
function letters(col: number) {
  let result = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26))
    result = String.fromCharCode(65 + ((n - 1) % 26)) + result;
  return result;
}

/** Structural edits move absolute refs too; clipboard translation must not be used here. */
export function rewriteAxisFormula(
  raw: string,
  ownerSheetId: number,
  target: Pick<SheetWorksheet, "id" | "title">,
  change: AxisChange,
): string {
  if (!raw.startsWith("=")) return raw;
  const ast = parseFormulaAst(raw);
  if (!ast) throw new Error("存在暂不支持解析的公式，请先修正该公式后再插入或删除行列");
  let changed = false;
  const visit = (node: FormulaAst): string => {
    switch (node.kind) {
      case "number":
        return String(node.value);
      case "string":
        return '"' + node.value.replaceAll('"', '""') + '"';
      case "boolean":
        return node.value ? "TRUE" : "FALSE";
      case "error":
        return node.code;
      case "name":
        return node.name;
      case "unary":
        return `(${node.op}${visit(node.arg)})`;
      case "percent":
        return `(${visit(node.arg)})%`;
      case "binary":
        return `(${visit(node.left)}${node.op}${visit(node.right)})`;
      case "call":
        return `${node.name}(${node.args.map(visit).join(",")})`;
      case "invoke":
        return `${visit(node.callee)}(${node.args.map(visit).join(",")})`;
      case "array":
        return `{${node.rows.map((row) => row.map(visit).join(",")).join(";")}}`;
      case "cell":
      case "range": {
        const affects = node.sheetName
          ? node.sheetName.toLowerCase() === target.title.toLowerCase()
          : ownerSheetId === target.id;
        if (!affects) return node.rawText;
        const bang = node.rawText.lastIndexOf("!"),
          prefix = bang < 0 ? "" : node.rawText.slice(0, bang + 1);
        if (node.kind === "cell") {
          const before = change.axis === "row" ? node.row : node.col,
            next = moveAxisPoint(before, change);
          if (next === before) return node.rawText;
          changed = true;
          if (next === null) return "#REF!";
          const row = change.axis === "row" ? next : node.row,
            col = change.axis === "col" ? next : node.col;
          return `${prefix}${node.colAbs ? "$" : ""}${letters(col)}${node.rowAbs ? "$" : ""}${row + 1}`;
        }
        const parts = node.rawText.slice(bang + 1).split(":");
        const original = parts.map((text) => {
          const cell = parseA1Token(text);
          return (
            cell ?? {
              row: /^\$?\d+$/.test(text) ? Number(text.replace("$", "")) - 1 : -1,
              col: parseColToken(text)?.col ?? -1,
            }
          );
        });
        const from = change.axis === "row" ? original[0].row : original[0].col,
          to = change.axis === "row" ? original[1].row : original[1].col;
        if (from < 0 || to < 0) return node.rawText;
        const moved = moveAxisRange(from, to, change);
        if (moved && moved[0] === from && moved[1] === to) return node.rawText;
        changed = true;
        if (!moved) return "#REF!";
        const endpoint = (index: 0 | 1) => {
          const row = change.axis === "row" ? moved[index] : original[index].row;
          const col = change.axis === "col" ? moved[index] : original[index].col;
          const text = parts[index] ?? parts[0];
          if (row < 0) return `${parseColToken(text)?.abs ? "$" : ""}${letters(col)}`;
          if (col < 0) return `${text.startsWith("$") ? "$" : ""}${row + 1}`;
          const absolute = parseA1Token(text);
          return `${absolute?.colAbs ? "$" : ""}${letters(col)}${absolute?.rowAbs ? "$" : ""}${row + 1}`;
        };
        return `${prefix}${endpoint(0)}:${endpoint(1)}`;
      }
    }
  };
  const rendered = visit(ast);
  return changed ? "=" + rendered : raw;
}
function moveRect<T extends SheetMerge>(rect: T, change: AxisChange): T | null {
  const range = moveAxisRange(
    change.axis === "row" ? rect.top : rect.left,
    change.axis === "row" ? rect.bottom : rect.right,
    change,
  );
  return range
    ? {
        ...rect,
        ...(change.axis === "row"
          ? { top: range[0], bottom: range[1] }
          : { left: range[0], right: range[1] }),
      }
    : null;
}
const list = <T extends SheetMerge>(items: readonly T[] | undefined, change: AxisChange) =>
  items?.flatMap((item) => {
    const next = moveRect(item, change);
    return next ? [next] : [];
  });

export function transformWorkbookAxis(
  snapshot: SheetSnapshot,
  target: SheetWorksheet,
  change: AxisChange,
) {
  for (const sheet of snapshot.sheets) {
    let modified = false;
    for (const cell of sheet.cells) {
      const rewritten = rewriteAxisFormula(cell.raw, sheet.id, target, change);
      if (rewritten !== cell.raw) {
        cell.raw = rewritten;
        cell.revision++;
        modified = true;
      }
    }
    if (sheet.id === target.id) {
      sheet.merges = list(sheet.merges, change) ?? [];
      sheet.validations = list(sheet.validations, change);
      sheet.conditionalFormats = list(sheet.conditionalFormats, change);
      sheet.protectedRanges = list(sheet.protectedRanges, change);
      sheet.charts = sheet.charts?.flatMap((chart) => {
        const next = moveRect(chart, change);
        return next
          ? [
              {
                ...next,
                headerRow:
                  chart.headerRow &&
                  !(
                    change.axis === "row" &&
                    change.kind === "delete" &&
                    chart.top >= change.index &&
                    chart.top < change.index + change.count
                  ),
              },
            ]
          : [];
      });
      sheet.sparklines = sheet.sparklines?.flatMap((spark) => {
        const destination = moveAxisPoint(change.axis === "row" ? spark.row : spark.col, change);
        const source = moveRect(
          {
            top: spark.sourceTop,
            bottom: spark.sourceBottom,
            left: spark.sourceLeft,
            right: spark.sourceRight,
          },
          change,
        );
        return destination === null || !source
          ? []
          : [
              {
                ...spark,
                ...(change.axis === "row" ? { row: destination } : { col: destination }),
                sourceTop: source.top,
                sourceBottom: source.bottom,
                sourceLeft: source.left,
                sourceRight: source.right,
              },
            ];
      });
      sheet.outlineGroups = sheet.outlineGroups?.flatMap((group) => {
        if (group.axis !== change.axis) return [group];
        const span = moveAxisRange(group.start, group.end, change);
        return span ? [{ ...group, start: span[0], end: span[1] }] : [];
      });
      const frozen = change.axis === "row" ? sheet.frozenRows : sheet.frozenCols;
      const nextFrozen =
        change.kind === "insert"
          ? frozen + (change.index < frozen ? change.count : 0)
          : frozen -
            Math.max(
              0,
              Math.min(frozen, change.index + change.count) - Math.min(frozen, change.index),
            );
      if (change.axis === "row") {
        sheet.frozenRows = nextFrozen;
        if (sheet.filter.headerRow !== undefined) {
          const header = moveAxisPoint(sheet.filter.headerRow, change);
          sheet.filter =
            header === null
              ? { enabled: false, rules: {} }
              : { ...sheet.filter, headerRow: header };
        }
      } else {
        sheet.frozenCols = nextFrozen;
        const rules: NonNullable<SheetWorksheet["filter"]["rules"]> = {};
        for (const [key, value] of Object.entries(sheet.filter.rules ?? {})) {
          const col = moveAxisPoint(Number(key), change);
          if (col !== null) rules[String(col)] = value;
        }
        const sort = sheet.filter.sort;
        const sortCol = sort ? moveAxisPoint(sort.col, change) : null;
        sheet.filter = {
          ...sheet.filter,
          rules,
          sort: sort && sortCol !== null ? { ...sort, col: sortCol } : undefined,
        };
      }
    }
    sheet.pivotTables = sheet.pivotTables?.flatMap((pivot) => {
      const owner = sheet.id === target.id,
        source = (pivot.sourceSheetId ?? sheet.id) === target.id;
      let next = { ...pivot };
      if (source) {
        const area = moveRect(next, change);
        if (!area) return [];
        next = area;
        modified = true;
        if (change.axis === "col") {
          next.rowFields = next.rowFields.flatMap((col) => {
            const moved = moveAxisPoint(col, change);
            return moved === null ? [] : [moved];
          });
          next.values = next.values.flatMap((value) => {
            const col = moveAxisPoint(value.col, change);
            return col === null ? [] : [{ ...value, col }];
          });
          if (!next.values.length) return [];
          next.colField =
            next.colField === undefined
              ? undefined
              : (moveAxisPoint(next.colField, change) ?? undefined);
        }
      }
      if (owner) {
        const key = change.axis === "row" ? "destRow" : "destCol";
        const value = next[key];
        if (value !== undefined) {
          const moved = moveAxisPoint(value, change);
          if (moved === null) return [];
          next[key] = moved;
        }
      }
      return [next];
    });
    if (modified && sheet.id !== target.id) sheet.revision++;
  }
}
