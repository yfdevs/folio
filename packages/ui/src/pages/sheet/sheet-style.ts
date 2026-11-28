import type { SheetCellStyle, SheetStylePatch } from "../../lib/api";

export const formulaTextLayout =
  "whitespace-pre-wrap [overflow-wrap:break-word] pt-2 pr-3 leading-4 sm:pt-1.5";

export function applyStylePatchLocally(
  base: SheetCellStyle | undefined,
  patch: SheetStylePatch,
): SheetCellStyle {
  const next: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key];
    else if (value !== undefined) next[key] = value;
  }
  return next as SheetCellStyle;
}
