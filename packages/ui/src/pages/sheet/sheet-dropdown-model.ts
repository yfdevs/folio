import type { SheetDataValidation } from "../../lib/api";
import { blue, orange, cyan, green, amber, pink, purple, slate } from "@radix-ui/colors";

export const DROPDOWN_COLORS = [
  blue.blue5,
  orange.orange5,
  cyan.cyan5,
  green.green5,
  amber.amber5,
  pink.pink5,
  purple.purple5,
  slate.slate5,
];
type Rect = Pick<SheetDataValidation, "top" | "left" | "bottom" | "right">;

export function dropdownValues(raw: string, rule: SheetDataValidation): string[] {
  return raw === "" ? [] : rule.multiple ? raw.split("\n") : [raw];
}

export function dropdownColor(rule: SheetDataValidation, value: string): string | undefined {
  if (rule.showColors === false) return undefined;
  const index = rule.options?.indexOf(value) ?? -1;
  const color = rule.optionColors?.[value];
  if (color && /^#[0-9a-f]{6}$/i.test(color)) return color;
  return index >= 0 ? DROPDOWN_COLORS[index % DROPDOWN_COLORS.length] : undefined;
}

/** Replace only the target area; retain the portions of existing rules outside it. */
export function replaceValidationRange(
  rules: SheetDataValidation[],
  range: Rect,
  next?: SheetDataValidation,
) {
  const result: SheetDataValidation[] = [];
  for (const rule of rules) {
    if (
      rule.bottom < range.top ||
      rule.top > range.bottom ||
      rule.right < range.left ||
      rule.left > range.right
    ) {
      result.push(rule);
      continue;
    }
    const top = Math.max(rule.top, range.top),
      bottom = Math.min(rule.bottom, range.bottom);
    const pieces = [
      { top: rule.top, bottom: range.top - 1, left: rule.left, right: rule.right },
      { top: range.bottom + 1, bottom: rule.bottom, left: rule.left, right: rule.right },
      { top, bottom, left: rule.left, right: range.left - 1 },
      { top, bottom, left: range.right + 1, right: rule.right },
    ];
    pieces.forEach((piece, index) => {
      if (piece.top <= piece.bottom && piece.left <= piece.right)
        result.push({ ...rule, ...piece, id: `${rule.id}-split-${index}` });
    });
  }
  if (next) result.push(next);
  return result;
}
